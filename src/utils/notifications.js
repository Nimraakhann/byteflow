// Notification Utility
// Manages notifications for all user types in localStorage

const NOTIFICATIONS_STORAGE_KEY = 'user_notifications'

/**
 * Get all notifications for a user
 * @param {string} userId - User ID
 * @param {boolean} unreadOnly - Whether to return only unread notifications
 */
export const getNotifications = (userId, unreadOnly = false) => {
  try {
    const notifications = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY)
    const allNotifications = notifications ? JSON.parse(notifications) : []
    
    let userNotifications = allNotifications.filter(n => String(n.userId) === String(userId))
    
    // Sort by date (newest first)
    userNotifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    
    if (unreadOnly) {
      userNotifications = userNotifications.filter(n => !n.read)
    }
    
    return userNotifications
  } catch (error) {
    console.error('Error reading notifications:', error)
    return []
  }
}

/**
 * Get unread notification count for a user
 */
export const getUnreadNotificationCount = (userId) => {
  const notifications = getNotifications(userId, true)
  return notifications.length
}

/**
 * Create a new notification
 * @param {Object} notificationData
 * @param {string} notificationData.userId - User ID to notify
 * @param {string} notificationData.type - Notification type ('payment_approved', 'student_assigned', 'course_approved', 'new_payment', 'course_submitted')
 * @param {string} notificationData.title - Notification title
 * @param {string} notificationData.message - Notification message
 * @param {Object} notificationData.data - Additional data (courseId, studentId, etc.)
 */
export const createNotification = (notificationData) => {
  try {
    const notifications = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY)
    const allNotifications = notifications ? JSON.parse(notifications) : []
    
    const newNotification = {
      id: Date.now() + Math.random(),
      userId: notificationData.userId,
      type: notificationData.type,
      title: notificationData.title,
      message: notificationData.message,
      data: notificationData.data || {},
      read: false,
      createdAt: new Date().toISOString()
    }
    
    allNotifications.push(newNotification)
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(allNotifications))
    
    // Dispatch custom event for notification
    window.dispatchEvent(new CustomEvent('newNotification', {
      detail: { userId: notificationData.userId, notification: newNotification }
    }))
    
    return { success: true, notification: newNotification }
  } catch (error) {
    console.error('Error creating notification:', error)
    return { success: false, message: 'Failed to create notification' }
  }
}

/**
 * Mark notification as read
 */
export const markNotificationAsRead = (notificationId) => {
  try {
    const notifications = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY)
    const allNotifications = notifications ? JSON.parse(notifications) : []
    
    const notification = allNotifications.find(n => n.id === notificationId)
    if (notification) {
      notification.read = true
      notification.readAt = new Date().toISOString()
      localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(allNotifications))
      
      // Dispatch event for notification read
      window.dispatchEvent(new CustomEvent('notificationRead', {
        detail: { userId: notification.userId, notificationId }
      }))
      
      return { success: true }
    }
    
    return { success: false, message: 'Notification not found' }
  } catch (error) {
    console.error('Error marking notification as read:', error)
    return { success: false, message: 'Failed to mark notification as read' }
  }
}

/**
 * Mark all notifications as read for a user
 */
export const markAllNotificationsAsRead = (userId) => {
  try {
    const notifications = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY)
    const allNotifications = notifications ? JSON.parse(notifications) : []
    
    allNotifications.forEach(n => {
      if (String(n.userId) === String(userId) && !n.read) {
        n.read = true
        n.readAt = new Date().toISOString()
      }
    })
    
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(allNotifications))
    
    window.dispatchEvent(new CustomEvent('allNotificationsRead', {
      detail: { userId }
    }))
    
    return { success: true }
  } catch (error) {
    console.error('Error marking all notifications as read:', error)
    return { success: false, message: 'Failed to mark all notifications as read' }
  }
}

/**
 * Delete a notification
 */
export const deleteNotification = (notificationId) => {
  try {
    const notifications = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY)
    const allNotifications = notifications ? JSON.parse(notifications) : []
    
    const filtered = allNotifications.filter(n => n.id !== notificationId)
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(filtered))
    
    return { success: true }
  } catch (error) {
    console.error('Error deleting notification:', error)
    return { success: false, message: 'Failed to delete notification' }
  }
}

// Notification type definitions with icons and colors
export const NOTIFICATION_TYPES = {
  payment_approved: {
    icon: 'bi-check-circle-fill',
    color: '#198754',
    bgColor: '#d1e7dd'
  },
  student_assigned: {
    icon: 'bi-person-plus-fill',
    color: '#0d6efd',
    bgColor: '#cfe2ff'
  },
  course_approved: {
    icon: 'bi-check-circle-fill',
    color: '#198754',
    bgColor: '#d1e7dd'
  },
  new_payment: {
    icon: 'bi-currency-dollar',
    color: '#ffc107',
    bgColor: '#fff3cd'
  },
  course_submitted: {
    icon: 'bi-file-earmark-plus-fill',
    color: '#0d6efd',
    bgColor: '#cfe2ff'
  },
  course_completed: {
    icon: 'bi-trophy-fill',
    color: '#ffc107',
    bgColor: '#fff3cd'
  },
  zoom_link: {
    icon: 'bi-camera-video-fill',
    color: '#c85716',
    bgColor: '#fff3cd'
  }
}

