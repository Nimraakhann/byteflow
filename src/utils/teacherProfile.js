// Teacher Profile Utility
// Manages teacher profile data in localStorage

const TEACHER_PROFILE_STORAGE_KEY = 'teacher_profiles'

/**
 * Save teacher profile data
 */
export const saveTeacherProfile = (userId, profileData) => {
  try {
    console.log('saveTeacherProfile called with:', {
      userId,
      profileData,
      education: profileData.education,
      educationLength: profileData.education?.length,
      educationIsArray: Array.isArray(profileData.education)
    })
    
    const profiles = getTeacherProfiles()
    const profileToSave = {
      ...profileData,
      updatedAt: new Date().toISOString()
    }
    
    console.log('Profile to save:', profileToSave)
    console.log('Education in profile to save:', profileToSave.education)
    console.log('Education length:', profileToSave.education?.length)
    
    profiles[userId] = profileToSave
    
    const jsonString = JSON.stringify(profiles)
    console.log('JSON string length:', jsonString.length)
    console.log('JSON contains education:', jsonString.includes('education'))
    
    localStorage.setItem(TEACHER_PROFILE_STORAGE_KEY, jsonString)
    
    // Immediately verify what was saved
    const verify = JSON.parse(localStorage.getItem(TEACHER_PROFILE_STORAGE_KEY))
    console.log('Verifying saved data:', verify[userId])
    console.log('Saved education:', verify[userId]?.education)
    console.log('Saved education length:', verify[userId]?.education?.length)
    
    return { success: true }
  } catch (error) {
    console.error('Error saving teacher profile:', error)
    return { success: false, message: 'Failed to save profile' }
  }
}

/**
 * Get teacher profile by user ID
 */
export const getTeacherProfile = (userId) => {
  try {
    const profiles = getTeacherProfiles()
    return profiles[userId] || null
  } catch (error) {
    console.error('Error getting teacher profile:', error)
    return null
  }
}

/**
 * Get all teacher profiles
 */
export const getTeacherProfiles = () => {
  try {
    const profiles = localStorage.getItem(TEACHER_PROFILE_STORAGE_KEY)
    return profiles ? JSON.parse(profiles) : {}
  } catch (error) {
    console.error('Error getting teacher profiles:', error)
    return {}
  }
}

/**
 * Update teacher profile
 */
export const updateTeacherProfile = (userId, updates) => {
  try {
    const profiles = getTeacherProfiles()
    if (profiles[userId]) {
      profiles[userId] = {
        ...profiles[userId],
        ...updates,
        updatedAt: new Date().toISOString()
      }
      localStorage.setItem(TEACHER_PROFILE_STORAGE_KEY, JSON.stringify(profiles))
      return { success: true }
    }
    return { success: false, message: 'Profile not found' }
  } catch (error) {
    console.error('Error updating teacher profile:', error)
    return { success: false, message: 'Failed to update profile' }
  }
}

/**
 * Review Management Functions
 */
const TEACHER_REVIEWS_STORAGE_KEY = 'teacher_reviews'

/**
 * Get all reviews for a teacher
 */
export const getTeacherReviews = (teacherId) => {
  try {
    const reviews = localStorage.getItem(TEACHER_REVIEWS_STORAGE_KEY)
    const allReviews = reviews ? JSON.parse(reviews) : {}
    return allReviews[teacherId] || []
  } catch (error) {
    console.error('Error getting teacher reviews:', error)
    return []
  }
}

/**
 * Add a review for a teacher
 */
export const addTeacherReview = (teacherId, reviewData) => {
  try {
    const reviews = localStorage.getItem(TEACHER_REVIEWS_STORAGE_KEY)
    const allReviews = reviews ? JSON.parse(reviews) : {}
    
    if (!allReviews[teacherId]) {
      allReviews[teacherId] = []
    }
    
    const newReview = {
      id: Date.now().toString(),
      ...reviewData,
      createdAt: new Date().toISOString()
    }
    
    allReviews[teacherId].push(newReview)
    localStorage.setItem(TEACHER_REVIEWS_STORAGE_KEY, JSON.stringify(allReviews))
    
    return { success: true, review: newReview }
  } catch (error) {
    console.error('Error adding teacher review:', error)
    return { success: false, message: 'Failed to add review' }
  }
}

/**
 * Check if a student has already reviewed a teacher
 */
export const hasStudentReviewed = (teacherId, studentId) => {
  try {
    const reviews = getTeacherReviews(teacherId)
    return reviews.some(review => review.studentId === studentId)
  } catch (error) {
    console.error('Error checking if student reviewed:', error)
    return false
  }
}

/**
 * Calculate average rating for a teacher
 */
export const getTeacherAverageRating = (teacherId) => {
  try {
    const reviews = getTeacherReviews(teacherId)
    if (reviews.length === 0) return 0
    
    const totalRating = reviews.reduce((sum, review) => sum + (review.rating || 0), 0)
    return totalRating / reviews.length
  } catch (error) {
    console.error('Error calculating average rating:', error)
    return 0
  }
}

