// Payment Screenshot Management Utility
// Manages payment screenshots for bank transfer verification

import { createNotification } from './notifications'
import { getRegisteredUsers } from './auth'

const STORAGE_KEY = 'payment_screenshots'
const BANK_REFERENCE_KEY = 'bank_reference_lookup'

const readBankReferences = () => {
  try {
    const stored = localStorage.getItem(BANK_REFERENCE_KEY)
    return stored ? JSON.parse(stored) : {}
  } catch (error) {
    console.error('Error reading bank reference map:', error)
    return {}
  }
}

const writeBankReferences = (references) => {
  try {
    localStorage.setItem(BANK_REFERENCE_KEY, JSON.stringify(references))
  } catch (error) {
    console.error('Error writing bank reference map:', error)
  }
}

const rememberBankReference = (transactionId, bankName) => {
  if (!transactionId || !bankName) return
  const trimmedTransaction = String(transactionId).trim()
  const trimmedBank = bankName.trim()
  if (!trimmedTransaction || !trimmedBank) return

  const references = readBankReferences()
  if (references[trimmedTransaction] === trimmedBank) {
    return
  }
  references[trimmedTransaction] = trimmedBank
  writeBankReferences(references)
}

/**
 * Get all payment screenshots (for admin)
 */
export const getAllPaymentScreenshots = () => {
  try {
    const screenshots = localStorage.getItem(STORAGE_KEY)
    if (!screenshots) return []

    const parsed = JSON.parse(screenshots)
    const references = readBankReferences()
    let referencesChanged = false
    let screenshotsChanged = false

    parsed.forEach(screenshot => {
      if (!screenshot || !screenshot.transactionId) {
        return
      }

      const transactionId = String(screenshot.transactionId).trim()
      const existingBankName = typeof screenshot.bankName === 'string'
        ? screenshot.bankName.trim()
        : ''

      if (existingBankName) {
        if (!references[transactionId]) {
          references[transactionId] = existingBankName
          referencesChanged = true
        }
      } else if (references[transactionId]) {
        screenshot.bankName = references[transactionId]
        screenshotsChanged = true
      }
    })

    if (screenshotsChanged) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed))
    }
    if (referencesChanged) {
      writeBankReferences(references)
    }

    return parsed
  } catch (error) {
    console.error('Error reading payment screenshots:', error)
    return []
  }
}

/**
 * Get payment screenshot by enrollment ID
 */
export const getPaymentScreenshot = (enrollmentId) => {
  try {
    const screenshots = getAllPaymentScreenshots()
    return screenshots.find(s => s.enrollmentId === enrollmentId)
  } catch (error) {
    console.error('Error getting payment screenshot:', error)
    return null
  }
}

/**
 * Get payment screenshot by course ID and student ID
 */
export const getPaymentScreenshotByCourseAndStudent = (courseId, studentId) => {
  try {
    const screenshots = getAllPaymentScreenshots()
    return screenshots.find(s => 
      s.courseId === courseId && 
      s.studentId === studentId
    )
  } catch (error) {
    console.error('Error getting payment screenshot:', error)
    return null
  }
}

/**
 * Add a payment screenshot
 */
export const addPaymentScreenshot = (screenshotData) => {
  try {
    const screenshots = getAllPaymentScreenshots()
    
    // Check if screenshot already exists for this enrollment
    const existing = screenshots.find(s => 
      s.courseId === screenshotData.courseId && 
      s.studentId === screenshotData.studentId
    )
    
    let screenshotId = null
    let isNewPayment = false
    
    const normalizedBankName = screenshotData.bankName?.trim() || null
    if (existing) {
      // Update existing screenshot
      screenshotId = existing.id
      Object.assign(existing, {
        ...screenshotData,
        bankName: normalizedBankName || existing.bankName || null,
        updatedAt: new Date().toISOString()
      })
    } else {
      // Add new screenshot
      isNewPayment = true
      const newScreenshot = {
        id: `screenshot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        enrollmentId: screenshotData.enrollmentId,
        courseId: screenshotData.courseId,
        studentId: screenshotData.studentId,
        studentName: screenshotData.studentName,
        courseTitle: screenshotData.courseTitle,
        screenshotUrl: screenshotData.screenshotUrl,
        status: 'pending', // 'pending' or 'confirmed'
        submittedAt: new Date().toISOString(),
        amountPaid: screenshotData.amountPaid || 0,
        transactionId: screenshotData.transactionId || null,
        bankName: normalizedBankName
      }
      screenshotId = newScreenshot.id
      screenshots.push(newScreenshot)
    }
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify(screenshots))
    if (normalizedBankName && screenshotData.transactionId) {
      rememberBankReference(screenshotData.transactionId, normalizedBankName)
    }
    
    // Notify general admin and payment admin about new payment (only for new payments, not updates)
    if (isNewPayment) {
      try {
        const users = getRegisteredUsers()
        const admins = users.filter(u => u.userType === 'general-admin' || u.userType === 'payment-admin')
        
        admins.forEach(admin => {
          createNotification({
            userId: admin.id,
            type: 'new_payment',
            title: 'New Payment Received',
            message: `New payment of PKR ${(screenshotData.amountPaid || 0).toLocaleString()} received from "${screenshotData.studentName || 'Student'}" for "${screenshotData.courseTitle || 'Course'}".`,
            data: {
              screenshotId: screenshotId,
              courseId: screenshotData.courseId,
              courseTitle: screenshotData.courseTitle,
              studentId: screenshotData.studentId,
              studentName: screenshotData.studentName,
            amountPaid: screenshotData.amountPaid,
            transactionId: screenshotData.transactionId,
            bankName: normalizedBankName
            }
          })
        })
      } catch (error) {
        console.error('Error creating new payment notification:', error)
      }
    }
    
    return { success: true }
  } catch (error) {
    console.error('Error adding payment screenshot:', error)
    return { success: false, message: 'Failed to save screenshot' }
  }
}

/**
 * Update payment screenshot status (admin function)
 */
export const updatePaymentScreenshotStatus = (screenshotId, status) => {
  try {
    const screenshots = getAllPaymentScreenshots()
    const screenshotIndex = screenshots.findIndex(s => s.id === screenshotId)
    if (screenshotIndex === -1) {
      return { success: false, message: 'Screenshot not found' }
    }

    const screenshot = screenshots[screenshotIndex]

    if (status === 'rejected') {
      const [removedScreenshot] = screenshots.splice(screenshotIndex, 1)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(screenshots))

      try {
        const enrollmentsRaw = localStorage.getItem('student_enrollments') || '[]'
        const allEnrollments = JSON.parse(enrollmentsRaw)
        const filteredEnrollments = allEnrollments.filter(enrollment => {
          return !(
            String(enrollment.courseId) === String(removedScreenshot.courseId) &&
            String(enrollment.studentId) === String(removedScreenshot.studentId)
          )
        })

        if (filteredEnrollments.length !== allEnrollments.length) {
          localStorage.setItem('student_enrollments', JSON.stringify(filteredEnrollments))
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('courseEnrolled'))
          }
        }
      } catch (error) {
        console.error('Error removing rejected enrollment:', error)
      }

      try {
        createNotification({
          userId: removedScreenshot.studentId,
          type: 'payment_rejected',
          title: 'Payment Rejected',
          message: `Your payment for "${removedScreenshot.courseTitle || 'Course'}" was rejected. Please upload a new screenshot or contact support.`,
          data: {
            courseId: removedScreenshot.courseId,
            transactionId: removedScreenshot.transactionId,
            bankName: removedScreenshot.bankName || null,
            amountPaid: removedScreenshot.amountPaid || 0
          }
        })
      } catch (error) {
        console.error('Error sending rejection notification:', error)
      }

      return { success: true, screenshot: removedScreenshot, removed: true }
    }

    screenshot.status = status
    screenshot.verifiedAt = status === 'confirmed' ? new Date().toISOString() : null
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify(screenshots))
    
    // Notify general admins when payment is confirmed
    if (status === 'confirmed') {
      try {
        const users = getRegisteredUsers()
        const generalAdmins = users.filter(u => u.userType === 'general-admin')
        
        generalAdmins.forEach(admin => {
          createNotification({
            userId: admin.id,
            type: 'payment_approved',
            title: 'Payment Approved',
            message: `Payment of PKR ${(screenshot.amountPaid || 0).toLocaleString()} from "${screenshot.studentName || 'Student'}" for "${screenshot.courseTitle || 'Course'}" has been approved.`,
            data: {
              screenshotId: screenshot.id,
              courseId: screenshot.courseId,
              courseTitle: screenshot.courseTitle,
              studentId: screenshot.studentId,
              studentName: screenshot.studentName,
              amountPaid: screenshot.amountPaid,
              transactionId: screenshot.transactionId,
              bankName: screenshot.bankName || null
            }
          })
        })
      } catch (error) {
        console.error('Error sending payment approval notification to general admins:', error)
      }
    }
    
    return { success: true, screenshot }
  } catch (error) {
    console.error('Error updating payment screenshot status:', error)
    return { success: false, message: 'Failed to update status' }
  }
}

/**
 * Get pending payment screenshots (for admin)
 */
export const getPendingPaymentScreenshots = () => {
  try {
    const screenshots = getAllPaymentScreenshots()
    return screenshots.filter(s => s.status === 'pending')
  } catch (error) {
    console.error('Error getting pending payment screenshots:', error)
    return []
  }
}

/**
 * Get confirmed payment screenshots (for admin)
 */
export const getConfirmedPaymentScreenshots = () => {
  try {
    const screenshots = getAllPaymentScreenshots()
    return screenshots.filter(s => s.status === 'confirmed')
  } catch (error) {
    console.error('Error getting confirmed payment screenshots:', error)
    return []
  }
}

/**
 * Check if payment is confirmed for a course enrollment
 */
export const isPaymentConfirmed = (courseId, studentId) => {
  try {
    const screenshot = getPaymentScreenshotByCourseAndStudent(courseId, studentId)
    return screenshot && screenshot.status === 'confirmed'
  } catch (error) {
    console.error('Error checking payment confirmation:', error)
    return false
  }
}

