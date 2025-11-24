// Course Enrollment Utility
// Manages student course enrollments in localStorage
// In a production app, this would be replaced with API calls to a backend

import { getCurrentUser, isAuthenticated, isStudent } from './auth'
import { isPaymentConfirmed } from './paymentScreenshot'
import { createNotification } from './notifications'

const STORAGE_KEY = 'student_enrollments'

/**
 * Get all enrolled courses for the current student
 */
export const getEnrolledCourses = () => {
  try {
    // Require authentication
    if (!isAuthenticated() || !isStudent()) {
      return []
    }

    const currentUser = getCurrentUser()
    if (!currentUser || !currentUser.id) {
      return []
    }

    const enrollments = localStorage.getItem(STORAGE_KEY)
    const allEnrollments = enrollments ? JSON.parse(enrollments) : []
    
    // Filter enrollments to only show current user's enrollments
    return allEnrollments.filter(e => String(e.studentId) === String(currentUser.id))
  } catch (error) {
    console.error('Error reading enrollments:', error)
    return []
  }
}

/**
 * Check if a student is enrolled in a specific course (active enrollment only)
 */
export const isEnrolled = (courseId) => {
  const enrollments = getEnrolledCourses()
  const currentUser = getCurrentUser()
  
  // Check if there's an active enrollment
  const activeEnrollment = enrollments.find(enrollment => 
    enrollment.courseId === courseId && enrollment.status === 'active'
  )
  
  if (activeEnrollment) {
    return true
  }
  
  // Check if there's a pending enrollment with confirmed payment
  const pendingEnrollment = enrollments.find(enrollment => 
    enrollment.courseId === courseId && enrollment.status === 'pending'
  )
  
  if (pendingEnrollment && currentUser) {
    // If payment is confirmed, the enrollment should be active
    // This handles the case where payment was confirmed but enrollment wasn't updated yet
    return isPaymentConfirmed(courseId, currentUser.id)
  }
  
  return false
}

/**
 * Check if a student has a pending enrollment for a course
 */
export const hasPendingEnrollment = (courseId) => {
  const enrollments = getEnrolledCourses()
  return enrollments.some(enrollment => enrollment.courseId === courseId && enrollment.status === 'pending')
}

/**
 * Enroll a student in a course
 * @param {Object} courseData - Course enrollment data
 * @param {boolean} courseData.requiresVerification - Whether enrollment requires manual verification (for bank transfers)
 */
export const enrollInCourse = (courseData) => {
  try {
    // Require authentication
    if (!isAuthenticated() || !isStudent()) {
      return { success: false, message: 'You must be logged in as a student to enroll in courses' }
    }

    const currentUser = getCurrentUser()
    if (!currentUser) {
      return { success: false, message: 'User not found. Please login again.' }
    }

    const enrollments = getEnrolledCourses()
    
    // Check if already enrolled (including pending)
    const existingEnrollment = enrollments.find(e => e.courseId === courseData.courseId)
    if (existingEnrollment) {
      // If pending, allow updating; if active, reject
      if (existingEnrollment.status === 'active') {
        return { success: false, message: 'Already enrolled in this course' }
      }
      // Remove pending enrollment if updating
      const filtered = enrollments.filter(e => e.courseId !== courseData.courseId)
      enrollments.length = 0
      enrollments.push(...filtered)
    }

    // Determine enrollment status
    const status = courseData.requiresVerification ? 'pending' : 'active'
    
    // Add new enrollment with authenticated user data
    const newEnrollment = {
      courseId: courseData.courseId,
      studentId: currentUser.id,
      studentName: currentUser.name,
      email: currentUser.email,
      enrolledDate: new Date().toISOString().split('T')[0],
      status: status, // 'active' or 'pending'
      progress: status === 'active' ? 0 : null, // No progress until verified
      lastAccessed: status === 'active' ? new Date().toISOString().split('T')[0] : null,
      currentSection: status === 'active' ? (courseData.firstSection || 'Introduction') : null,
      paymentMethod: courseData.paymentMethod || 'Unknown',
      transactionId: courseData.transactionId || null,
      amountPaid: courseData.amountPaid || 0,
      verificationRequired: courseData.requiresVerification || false,
      submittedDate: new Date().toISOString()
    }

    enrollments.push(newEnrollment)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(enrollments))
    
    // Notify teacher if they are assigned as instructor for this course
    try {
      // Import functions dynamically to avoid circular dependency
      import('./courseManagement').then(({ getInstructorAssignments, getAllCourses }) => {
        const assignments = getInstructorAssignments()
        const assignment = assignments[courseData.courseId]
        
        if (assignment && assignment.teacherId) {
          // Get course details for notification
          const allCourses = getAllCourses(true)
          const course = allCourses.find(c => c.id === courseData.courseId)
          const courseTitle = course?.title || 'Course'
          
          // Only notify if enrollment is active (not pending)
          if (status === 'active') {
            createNotification({
              userId: assignment.teacherId,
              type: 'student_assigned',
              title: 'New Student Enrolled!',
              message: `${currentUser.name || 'A student'} has enrolled in "${courseTitle}" which you teach.`,
              data: {
                courseId: courseData.courseId,
                courseTitle: courseTitle,
                studentId: currentUser.id,
                studentName: currentUser.name
              }
            })
          }
        }
      }).catch(error => {
        console.error('Error creating student enrollment notification:', error)
      })
    } catch (error) {
      console.error('Error creating student enrollment notification:', error)
    }
    
    return { success: true, enrollment: newEnrollment }
  } catch (error) {
    console.error('Error enrolling in course:', error)
    return { success: false, message: 'Failed to enroll in course' }
  }
}

/**
 * Verify and activate a pending enrollment (admin function)
 * Can be called with just courseId, or with courseId and studentId for more specific lookup
 */
export const verifyEnrollment = (courseId, studentId = null) => {
  try {
    // Get all enrollments (not filtered by current user, since admin can verify any student's enrollment)
    const allEnrollments = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    
    // Normalize courseId to handle both string and number types
    const normalizedCourseId = String(courseId)
    
    console.log('Verifying enrollment:', { courseId, normalizedCourseId, studentId, totalEnrollments: allEnrollments.length })
    console.log('All enrollments:', allEnrollments.map(e => ({ 
      courseId: e.courseId, 
      courseIdType: typeof e.courseId,
      studentId: e.studentId, 
      status: e.status 
    })))
    
    // Find the enrollment - if studentId is provided, use it; otherwise find any pending enrollment for the course
    let enrollment
    if (studentId) {
      enrollment = allEnrollments.find(e => 
        String(e.courseId) === normalizedCourseId && 
        String(e.studentId) === String(studentId) && 
        e.status === 'pending'
      )
    } else {
      enrollment = allEnrollments.find(e => 
        String(e.courseId) === normalizedCourseId && 
        e.status === 'pending'
      )
    }
    
    if (enrollment) {
      console.log('Found enrollment to verify:', enrollment)
      enrollment.status = 'active'
      enrollment.progress = 0
      enrollment.lastAccessed = new Date().toISOString().split('T')[0]
      enrollment.currentSection = 'Introduction'
      enrollment.verifiedDate = new Date().toISOString()
      enrollment.progress = 0
      enrollment.lastAccessed = new Date().toISOString().split('T')[0]
      enrollment.currentSection = 'Introduction'
      enrollment.verifiedDate = new Date().toISOString()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(allEnrollments))
      
      console.log('Enrollment updated to active:', enrollment)
      
      // Dispatch event to notify student dashboard of enrollment verification
      window.dispatchEvent(new CustomEvent('enrollmentVerified', {
        detail: { courseId: normalizedCourseId, studentId: enrollment.studentId, verified: true }
      }))
      
      // Notify student (and teacher) that payment has been approved
      try {
        // Import helpers dynamically to avoid circular dependency
        import('./courseManagement').then(({ getAllCourses, getInstructorAssignments }) => {
          const allCourses = getAllCourses(true)
          const course = allCourses.find(c => c.id === parseInt(normalizedCourseId))
          const courseTitle = course?.title || 'Course'
          
          // Student notification
          createNotification({
            userId: enrollment.studentId,
            type: 'payment_approved',
            title: 'Payment Approved!',
            message: `Your payment for "${courseTitle}" has been approved. You now have access to the course!`,
            data: {
              courseId: normalizedCourseId,
              courseTitle: courseTitle
            }
          })

          // Teacher notification (student has been assigned)
          try {
            const assignments = typeof getInstructorAssignments === 'function'
              ? getInstructorAssignments()
              : null
            const assignment = assignments?.[parseInt(normalizedCourseId)]
            
            if (assignment?.teacherId) {
              createNotification({
                userId: assignment.teacherId,
                type: 'student_assigned',
                title: 'New Student Verified!',
                message: `${enrollment.studentName || 'A student'} is now active in "${courseTitle}".`,
                data: {
                  courseId: normalizedCourseId,
                  courseTitle: courseTitle,
                  studentId: enrollment.studentId,
                  studentName: enrollment.studentName || 'Student'
                }
              })
            }
          } catch (teacherNotifyError) {
            console.error('Error notifying teacher of verified student:', teacherNotifyError)
          }
        }).catch(error => {
          console.error('Error creating payment approval notification:', error)
        })
      } catch (error) {
        console.error('Error creating payment approval notification:', error)
      }
      
      return { success: true, enrollment }
    }
    
    console.error('Pending enrollment not found. Searched for:', { 
      courseId: normalizedCourseId, 
      studentId, 
      availableEnrollments: allEnrollments.map(e => ({
        courseId: e.courseId,
        studentId: e.studentId,
        status: e.status
      }))
    })
    
    return { success: false, message: 'Pending enrollment not found' }
  } catch (error) {
    console.error('Error verifying enrollment:', error)
    return { success: false, message: 'Failed to verify enrollment' }
  }
}

/**
 * Get pending enrollments (for admin)
 */
export const getPendingEnrollments = () => {
  try {
    const enrollments = getEnrolledCourses()
    return enrollments.filter(e => e.status === 'pending')
  } catch (error) {
    console.error('Error getting pending enrollments:', error)
    return []
  }
}

/**
 * Update course progress (only for active enrollments)
 */
export const updateCourseProgress = (courseId, progress, currentSection = null) => {
  try {
    const enrollments = getEnrolledCourses()
    const enrollment = enrollments.find(e => e.courseId === courseId && e.status === 'active')
    
    if (enrollment) {
      const previousProgress = enrollment.progress || 0
      const newProgress = Math.min(100, Math.max(0, progress))
      enrollment.progress = newProgress
      enrollment.lastAccessed = new Date().toISOString().split('T')[0]
      if (currentSection) {
        enrollment.currentSection = currentSection
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(enrollments))
      
      // Check if course was just completed (progress reached 100% from less than 100%)
      if (newProgress >= 100 && previousProgress < 100) {
        // Import createNotification dynamically to avoid circular dependencies
        import('../utils/notifications').then(({ createNotification }) => {
          import('../utils/courseManagement').then(({ getAllCourses }) => {
            import('../pages/Training/coursesData').then(({ coursesData }) => {
              const allCourses = [...coursesData, ...getAllCourses()]
              const course = allCourses.find(c => c.id === parseInt(courseId))
              const courseName = course ? course.title : 'Course'
              
              createNotification({
                userId: enrollment.studentId,
                type: 'course_completed',
                title: '🎉 Course Completed!',
                message: `Congratulations! You have successfully completed "${courseName}". Great job!`,
                data: {
                  courseId,
                  courseName
                }
              })
            })
          })
        }).catch(err => console.error('Error creating completion notification:', err))
      }
      
      return { success: true }
    }
    
    return { success: false, message: 'Active enrollment not found' }
  } catch (error) {
    console.error('Error updating progress:', error)
    return { success: false, message: 'Failed to update progress' }
  }
}

/**
 * Get completed sections for a student in a course (works for teachers too)
 */
export const getCompletedSections = (courseId, studentId) => {
  try {
    const enrollments = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    const enrollment = enrollments.find(e => 
      e.courseId === parseInt(courseId) && 
      e.studentId === studentId && 
      e.status === 'active'
    )
    
    return enrollment?.completedSections || []
  } catch (error) {
    console.error('Error getting completed sections:', error)
    return []
  }
}

/**
 * Mark a section as completed for a student (works for teachers too)
 */
export const markSectionCompleted = (courseId, studentId, sectionIndex) => {
  try {
    const enrollments = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    const enrollment = enrollments.find(e => 
      e.courseId === parseInt(courseId) && 
      e.studentId === studentId && 
      e.status === 'active'
    )
    
    if (!enrollment) {
      return { success: false, message: 'Active enrollment not found' }
    }
    
    // Initialize completedSections array if it doesn't exist
    if (!enrollment.completedSections) {
      enrollment.completedSections = []
    }
    
    // Add section if not already completed
    if (!enrollment.completedSections.includes(sectionIndex)) {
      enrollment.completedSections.push(sectionIndex)
      enrollment.completedSections.sort((a, b) => a - b) // Keep sorted
    }
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify(enrollments))
    return { success: true, completedSections: enrollment.completedSections }
  } catch (error) {
    console.error('Error marking section completed:', error)
    return { success: false, message: 'Failed to mark section as completed' }
  }
}

/**
 * Unmark a section as completed for a student (works for teachers too)
 */
export const unmarkSectionCompleted = (courseId, studentId, sectionIndex) => {
  try {
    const enrollments = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    const enrollment = enrollments.find(e => 
      e.courseId === parseInt(courseId) && 
      e.studentId === studentId && 
      e.status === 'active'
    )
    
    if (!enrollment) {
      return { success: false, message: 'Active enrollment not found' }
    }
    
    if (enrollment.completedSections) {
      enrollment.completedSections = enrollment.completedSections.filter(idx => idx !== sectionIndex)
    }
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify(enrollments))
    return { success: true, completedSections: enrollment.completedSections || [] }
  } catch (error) {
    console.error('Error unmarking section completed:', error)
    return { success: false, message: 'Failed to unmark section as completed' }
  }
}

/**
 * Calculate and update progress based on completed sections (works for teachers too)
 */
export const calculateAndUpdateProgress = (courseId, studentId, totalSections) => {
  try {
    const completedSections = getCompletedSections(courseId, studentId)
    const progress = totalSections > 0 
      ? Math.round((completedSections.length / totalSections) * 100)
      : 0
    
    // Update progress directly (bypassing auth check for teachers)
    const enrollments = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    const enrollment = enrollments.find(e => 
      e.courseId === parseInt(courseId) && 
      e.studentId === studentId && 
      e.status === 'active'
    )
    
    if (enrollment) {
      const previousProgress = enrollment.progress || 0
      const newProgress = Math.min(100, Math.max(0, progress))
      enrollment.progress = newProgress
      enrollment.lastAccessed = new Date().toISOString().split('T')[0]
      localStorage.setItem(STORAGE_KEY, JSON.stringify(enrollments))
      
      // Check if course was just completed (progress reached 100% from less than 100%)
      if (newProgress >= 100 && previousProgress < 100) {
        // Import createNotification dynamically to avoid circular dependencies
        import('../utils/notifications').then(({ createNotification }) => {
          import('../utils/courseManagement').then(({ getAllCourses }) => {
            import('../pages/Training/coursesData').then(({ coursesData }) => {
              const allCourses = [...coursesData, ...getAllCourses()]
              const course = allCourses.find(c => c.id === parseInt(courseId))
              const courseName = course ? course.title : 'Course'
              
              createNotification({
                userId: studentId,
                type: 'course_completed',
                title: '🎉 Course Completed!',
                message: `Congratulations! You have successfully completed "${courseName}". Great job!`,
                data: {
                  courseId,
                  courseName
                }
              })
            })
          })
        }).catch(err => console.error('Error creating completion notification:', err))
      }
      
      return { success: true, progress, completedCount: completedSections.length }
    }
    
    return { success: false, message: 'Active enrollment not found' }
  } catch (error) {
    console.error('Error calculating progress:', error)
    return { success: false, message: 'Failed to calculate progress' }
  }
}

/**
 * Remove enrollment (for testing/admin purposes)
 */
export const removeEnrollment = (courseId) => {
  try {
    const enrollments = getEnrolledCourses()
    const filtered = enrollments.filter(e => e.courseId !== courseId)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered))
    return { success: true }
  } catch (error) {
    console.error('Error removing enrollment:', error)
    return { success: false, message: 'Failed to remove enrollment' }
  }
}

