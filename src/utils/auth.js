// Authentication Utility
// Manages user authentication and registration in localStorage
// In a production app, this would use secure tokens and API calls to a backend

const AUTH_STORAGE_KEY = 'user_auth'
const USER_STORAGE_KEY = 'user_data'
const USERS_STORAGE_KEY = 'registered_users'

/**
 * Simple password hashing function
 * Note: In production, use a proper backend with bcrypt or similar
 */
const hashPassword = (password) => {
  let hash = 0
  if (password.length === 0) return hash.toString()
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32bit integer
  }
  return Math.abs(hash).toString(36)
}

/**
 * Get all registered users
 */
export const getRegisteredUsers = () => {
  try {
    const users = localStorage.getItem(USERS_STORAGE_KEY)
    return users ? JSON.parse(users) : []
  } catch (error) {
    console.error('Error reading registered users:', error)
    return []
  }
}

/**
 * Save registered users
 */
const saveRegisteredUsers = (users) => {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users))
    return true
  } catch (error) {
    console.error('Error saving registered users:', error)
    return false
  }
}

/**
 * Register a new user
 */
export const registerUser = (userData) => {
  try {
    const { name, email, password, userType } = userData

    // Validate input
    if (!name || !name.trim()) {
      return { success: false, message: 'Name is required' }
    }
    if (!email || !email.trim()) {
      return { success: false, message: 'Email is required' }
    }
    if (!password || password.length < 6) {
      return { success: false, message: 'Password must be at least 6 characters long' }
    }
    if (!userType || (userType !== 'student' && userType !== 'teacher' && userType !== 'admin')) {
      return { success: false, message: 'Invalid user type' }
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email.trim())) {
      return { success: false, message: 'Invalid email format' }
    }

    // Check if user already exists
    const users = getRegisteredUsers()
    const existingUser = users.find(u => u.email.toLowerCase() === email.trim().toLowerCase())
    if (existingUser) {
      return { success: false, message: 'Email already registered. Please login instead.' }
    }

    // Hash password
    const hashedPassword = hashPassword(password)

    // Create user object
    const newUser = {
      id: `${userType}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: hashedPassword,
      userType: userType,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    // Save user
    users.push(newUser)
    if (!saveRegisteredUsers(users)) {
      return { success: false, message: 'Failed to save user' }
    }

    return { success: true, user: newUser }
  } catch (error) {
    console.error('Error registering user:', error)
    return { success: false, message: 'An error occurred during registration' }
  }
}

/**
 * Login user with email and password
 */
export const loginUser = (email, password) => {
  try {
    // Validate input
    if (!email || !email.trim()) {
      return { success: false, message: 'Email is required' }
    }
    if (!password) {
      return { success: false, message: 'Password is required' }
    }

    // Admin logins (admins can only login, not register)
    const emailLower = email.trim().toLowerCase()
    
    // Payment Admin login
    const isPaymentAdmin = (emailLower === 'payment@byteflow.com' || emailLower === 'paymentadmin') && 
                          (password === 'payment123' || password === 'payment')
    
    // General Admin (Content Moderator) login
    const isGeneralAdmin = (emailLower === 'admin@byteflow.com' || emailLower === 'admin' || emailLower === 'moderator@byteflow.com') && 
                          (password === 'admin123' || password === 'admin')
    
    if (isPaymentAdmin) {
      const paymentAdmin = {
        id: 'admin-payment-1',
        name: 'Payment Administrator',
        email: 'payment@byteflow.com',
        userType: 'payment-admin',
        adminType: 'payment',
        loginDate: new Date().toISOString()
      }
      localStorage.setItem(AUTH_STORAGE_KEY, 'true')
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(paymentAdmin))
      window.dispatchEvent(new Event('userLogin'))
      return { success: true, user: paymentAdmin }
    }
    
    if (isGeneralAdmin) {
      const generalAdmin = {
        id: 'admin-general-1',
        name: 'Admin',
        email: 'admin@byteflow.com',
        userType: 'general-admin',
        adminType: 'general',
        loginDate: new Date().toISOString()
      }
      localStorage.setItem(AUTH_STORAGE_KEY, 'true')
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(generalAdmin))
      window.dispatchEvent(new Event('userLogin'))
      return { success: true, user: generalAdmin }
    }

    // Find user
    const users = getRegisteredUsers()
    const user = users.find(u => u.email.toLowerCase() === emailLower)
    
    if (!user) {
      return { success: false, message: 'Invalid email or password' }
    }

    // Verify password
    const hashedPassword = hashPassword(password)
    if (user.password !== hashedPassword) {
      return { success: false, message: 'Invalid email or password' }
    }

    // Create session user data (without password)
    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      userType: user.userType,
      loginDate: new Date().toISOString()
    }

    // Set authentication state
    localStorage.setItem(AUTH_STORAGE_KEY, 'true')
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(sessionUser))

    // Update last login
    user.updatedAt = new Date().toISOString()
    user.lastLogin = new Date().toISOString()
    saveRegisteredUsers(users)

    // Dispatch login event
    window.dispatchEvent(new Event('userLogin'))

    return { success: true, user: sessionUser }
  } catch (error) {
    console.error('Error logging in user:', error)
    return { success: false, message: 'An error occurred during login' }
  }
}

/**
 * Get current user authentication state
 */
export const getAuthUser = () => {
  try {
    const auth = localStorage.getItem(AUTH_STORAGE_KEY)
    const userData = localStorage.getItem(USER_STORAGE_KEY)
    
    if (auth && userData) {
      return {
        isAuthenticated: auth === 'true',
        user: JSON.parse(userData)
      }
    }
    
    return {
      isAuthenticated: false,
      user: null
    }
  } catch (error) {
    console.error('Error reading auth state:', error)
    return {
      isAuthenticated: false,
      user: null
    }
  }
}

/**
 * Logout user
 */
export const logoutUser = () => {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    localStorage.removeItem(USER_STORAGE_KEY)
    
    // Dispatch logout event
    window.dispatchEvent(new Event('userLogout'))
    
    return { success: true }
  } catch (error) {
    console.error('Error logging out user:', error)
    return { success: false, message: 'Failed to logout' }
  }
}

/**
 * Check if user is authenticated
 */
export const isAuthenticated = () => {
  const auth = getAuthUser()
  return auth.isAuthenticated
}

/**
 * Get current user
 */
export const getCurrentUser = () => {
  const auth = getAuthUser()
  return auth.user
}

/**
 * Check if user is a student
 */
export const isStudent = () => {
  const user = getCurrentUser()
  return user && user.userType === 'student'
}

/**
 * Check if user is a teacher
 */
export const isTeacher = () => {
  const user = getCurrentUser()
  return user && user.userType === 'teacher'
}

/**
 * Check if user is an admin (any type)
 */
export const isAdmin = () => {
  const user = getCurrentUser()
  if (!user) return false
  return user.userType === 'admin' || 
         user.userType === 'payment-admin' || 
         user.userType === 'general-admin' ||
         user.email === 'admin@byteflow.com' ||
         user.email === 'payment@byteflow.com'
}

/**
 * Check if user is a Payment Admin
 */
export const isPaymentAdmin = () => {
  const user = getCurrentUser()
  if (!user) return false
  return user.userType === 'payment-admin' || 
         (user.userType === 'admin' && user.adminType === 'payment') ||
         user.email === 'payment@byteflow.com'
}

/**
 * Check if user is a General Admin (Content Moderator)
 */
export const isGeneralAdmin = () => {
  const user = getCurrentUser()
  if (!user) return false
  return user.userType === 'general-admin' || 
         (user.userType === 'admin' && user.adminType === 'general') ||
         user.email === 'admin@byteflow.com' ||
         user.email === 'moderator@byteflow.com'
}

/**
 * Get user profile link based on user type
 */
export const getUserProfileLink = () => {
  const user = getCurrentUser()
  if (!user) return null
  
  if (user.userType === 'student') {
    return '/training/student'
  } else if (user.userType === 'teacher') {
    return `/training/teacher/${user.id || '1'}`
  }
  
  return null
}

/**
 * Check if email is already registered
 */
export const isEmailRegistered = (email) => {
  try {
    const users = getRegisteredUsers()
    return users.some(u => u.email.toLowerCase() === email.trim().toLowerCase())
  } catch (error) {
    console.error('Error checking email:', error)
    return false
  }
}
