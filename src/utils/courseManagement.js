// Course Management Utility
// Manages courses created by teachers and instructor assignments in localStorage

import { createNotification } from './notifications'

const COURSES_STORAGE_KEY = 'teacher_courses'
const INSTRUCTOR_ASSIGNMENTS_KEY = 'course_instructors'

/**
 * Get all courses (both default and teacher-created)
 * @param {boolean} includePending - Whether to include pending courses (default: false for students, true for admins)
 */
export const getAllCourses = (includePending = false) => {
  try {
    const teacherCourses = localStorage.getItem(COURSES_STORAGE_KEY)
    const courses = teacherCourses ? JSON.parse(teacherCourses) : []
    
    // Filter out pending courses unless explicitly requested
    if (!includePending) {
      return courses.filter(c => c.status === 'approved' || !c.status)
    }
    
    return courses
  } catch (error) {
    console.error('Error reading courses:', error)
    return []
  }
}

/**
 * Get pending courses (for admin review)
 */
export const getPendingCourses = () => {
  try {
    const courses = getAllCourses(true)
    return courses.filter(c => c.status === 'pending')
  } catch (error) {
    console.error('Error reading pending courses:', error)
    return []
  }
}

/**
 * Approve a course (admin function)
 */
export const approveCourse = (courseId, adminId, adminName) => {
  try {
    const courses = getAllCourses(true)
    const course = courses.find(c => c.id === courseId)
    
    if (!course) {
      return { success: false, message: 'Course not found' }
    }
    
    course.status = 'approved'
    course.approvedAt = new Date().toISOString()
    course.approvedBy = adminId
    course.approvedByName = adminName
    course.updatedAt = new Date().toISOString()
    
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(courses))
    
    // Dispatch event for course approval
    window.dispatchEvent(new CustomEvent('courseApproved', {
      detail: { courseId, adminId }
    }))
    
    // Notify teacher if course was created by a teacher
    try {
      if (course.createdBy && course.createdByRole === 'teacher') {
        createNotification({
          userId: course.createdBy,
          type: 'course_approved',
          title: 'Course Approved!',
          message: `Your course "${course.title}" has been approved by the admin and is now live in the catalog.`,
          data: {
            courseId: courseId,
            courseTitle: course.title
          }
        })
      }
    } catch (error) {
      console.error('Error creating course approval notification:', error)
    }
    
    return { success: true, course }
  } catch (error) {
    console.error('Error approving course:', error)
    return { success: false, message: 'Failed to approve course' }
  }
}

/**
 * Reject a course (admin function)
 */
export const rejectCourse = (courseId, adminId, adminName, reason = '') => {
  try {
    const courses = getAllCourses(true)
    const course = courses.find(c => c.id === courseId)
    
    if (!course) {
      return { success: false, message: 'Course not found' }
    }
    
    course.status = 'rejected'
    course.rejectedAt = new Date().toISOString()
    course.rejectedBy = adminId
    course.rejectedByName = adminName
    course.rejectionReason = reason
    course.updatedAt = new Date().toISOString()
    
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(courses))
    
    return { success: true, course }
  } catch (error) {
    console.error('Error rejecting course:', error)
    return { success: false, message: 'Failed to reject course' }
  }
}

/**
 * Save a new course created by a teacher
 * Courses are saved with 'pending' status and need admin approval
 */
export const saveTeacherCourse = (courseData) => {
  try {
    const courses = getAllCourses(true) // Include pending courses
    const newCourse = {
      ...courseData,
      id: courseData.id || Date.now(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: courseData.createdBy, // teacher user ID
      teacherName: courseData.teacherName, // teacher's full name
      status: courseData.status || 'pending', // 'pending', 'approved', 'rejected'
      submittedAt: new Date().toISOString(),
      approvedAt: null,
      approvedBy: null,
      rejectionReason: null
    }
    
    // Check if course with same ID exists
    const existingIndex = courses.findIndex(c => c.id === newCourse.id)
    if (existingIndex >= 0) {
      // Preserve status if updating existing course (unless explicitly changed)
      const existingStatus = courses[existingIndex].status
      courses[existingIndex] = { 
        ...courses[existingIndex], 
        ...newCourse, 
        status: newCourse.status || existingStatus || 'pending',
        updatedAt: new Date().toISOString() 
      }
    } else {
      courses.push(newCourse)
    }
    
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(courses))
    
    // Notify general admin when a teacher uploads a new course
    try {
      if (newCourse.status === 'pending' && newCourse.createdByRole === 'teacher') {
        // Import getRegisteredUsers dynamically to avoid circular dependency
        import('./auth').then(({ getRegisteredUsers }) => {
          const users = getRegisteredUsers()
          const generalAdmins = users.filter(u => u.userType === 'general-admin')
          
          generalAdmins.forEach(admin => {
            createNotification({
              userId: admin.id,
              type: 'course_submitted',
              title: 'New Course Submitted',
              message: `Teacher "${newCourse.teacherName || 'A teacher'}" has submitted a new course "${newCourse.title}" for approval.`,
              data: {
                courseId: newCourse.id,
                courseTitle: newCourse.title,
                teacherId: newCourse.createdBy,
                teacherName: newCourse.teacherName
              }
            })
          })
        }).catch(error => {
          console.error('Error creating course submission notification:', error)
        })
      }
    } catch (error) {
      console.error('Error creating course submission notification:', error)
    }
    
    return { success: true, course: newCourse }
  } catch (error) {
    console.error('Error saving course:', error)
    return { success: false, message: 'Failed to save course' }
  }
}

/**
 * Get instructor assignments (which teacher teaches which course)
 */
export const getInstructorAssignments = () => {
  try {
    const assignments = localStorage.getItem(INSTRUCTOR_ASSIGNMENTS_KEY)
    return assignments ? JSON.parse(assignments) : {}
  } catch (error) {
    console.error('Error reading instructor assignments:', error)
    return {}
  }
}

/**
 * Assign a teacher as instructor to an existing course
 */
export const assignInstructorToCourse = (courseId, teacherId, teacherName) => {
  try {
    const assignments = getInstructorAssignments()
    const existingAssignment = assignments[courseId]
    
    // Only notify if this is a new assignment (not updating existing)
    const isNewAssignment = !existingAssignment || existingAssignment.teacherId !== teacherId
    
    assignments[courseId] = {
      teacherId,
      teacherName,
      assignedAt: new Date().toISOString()
    }
    localStorage.setItem(INSTRUCTOR_ASSIGNMENTS_KEY, JSON.stringify(assignments))
    
    // Notify teacher when a student is assigned to their course
    if (isNewAssignment) {
      try {
        // Get course details for notification
        const courses = getAllCourses(true)
        const course = courses.find(c => c.id === courseId)
        const courseTitle = course?.title || 'Course'
        
        // Get students enrolled in this course (read directly from localStorage to avoid circular dependency)
        try {
          const allEnrollments = JSON.parse(localStorage.getItem('student_enrollments') || '[]')
          const courseEnrollments = allEnrollments.filter(e => String(e.courseId) === String(courseId) && e.status === 'active')
          const studentCount = courseEnrollments.length
          
          if (studentCount > 0) {
            createNotification({
              userId: teacherId,
              type: 'student_assigned',
              title: 'New Students Assigned!',
              message: `You have been assigned as instructor for "${courseTitle}". ${studentCount} ${studentCount === 1 ? 'student is' : 'students are'} currently enrolled.`,
              data: {
                courseId: courseId,
                courseTitle: courseTitle,
                studentCount: studentCount
              }
            })
          }
        } catch (enrollmentError) {
          console.error('Error reading enrollments for notification:', enrollmentError)
        }
      } catch (error) {
        console.error('Error creating student assignment notification:', error)
      }
    }
    
    return { success: true }
  } catch (error) {
    console.error('Error assigning instructor:', error)
    return { success: false, message: 'Failed to assign instructor' }
  }
}

/**
 * Get instructor name for a course (checks both teacher-created courses and assignments)
 * Note: Courses created by moderators/admins are NOT considered as having an assigned instructor
 */
export const getCourseInstructor = (courseId) => {
  try {
    // First check instructor assignments (this is the primary way to assign instructors)
    const assignments = getInstructorAssignments()
    const assignment = assignments[courseId]
    if (assignment && assignment.teacherName) {
      return assignment.teacherName
    }
    
    // Then check if it's a teacher-created course (not moderator-created)
    const teacherCourses = getAllCourses(true) // Include all courses to check createdByRole
    const teacherCourse = teacherCourses.find(c => c.id === courseId)
    
    // Only return teacherName if the course was created by a teacher, not an admin/moderator
    if (teacherCourse && teacherCourse.teacherName) {
      const createdByRole = teacherCourse.createdByRole
      // If createdByRole is explicitly 'teacher', or if createdBy starts with 'teacher-', it's a teacher-created course
      const isTeacherCreated = createdByRole === 'teacher' || 
                               (typeof teacherCourse.createdBy === 'string' && teacherCourse.createdBy.startsWith('teacher-'))
      
      if (isTeacherCreated) {
        return teacherCourse.teacherName
      }
      // If it's admin-created (createdByRole === 'admin' or no createdByRole), don't return teacherName
      // This ensures moderator-created courses behave like default courses without assigned teachers
    }
    
    return null
  } catch (error) {
    console.error('Error getting course instructor:', error)
    return null
  }
}

/**
 * Get courses created by a specific teacher
 */
export const getCoursesByTeacher = (teacherId) => {
  try {
    const courses = getAllCourses(true) // Include pending courses for teachers
    return courses.filter(c => c.createdBy === teacherId)
  } catch (error) {
    console.error('Error getting teacher courses:', error)
    return []
  }
}

/**
 * Get courses where a teacher is assigned as instructor
 */
export const getCoursesAssignedToTeacher = (teacherId) => {
  try {
    const assignments = getInstructorAssignments()
    const assignedCourseIds = Object.keys(assignments).filter(
      courseId => assignments[courseId].teacherId === teacherId
    )
    return assignedCourseIds.map(id => parseInt(id))
  } catch (error) {
    console.error('Error getting assigned courses:', error)
    return []
  }
}

/**
 * Remove instructor assignment from a course
 */
export const removeInstructorFromCourse = (courseId) => {
  try {
    const assignments = getInstructorAssignments()
    delete assignments[courseId]
    localStorage.setItem(INSTRUCTOR_ASSIGNMENTS_KEY, JSON.stringify(assignments))
    return { success: true }
  } catch (error) {
    console.error('Error removing instructor:', error)
    return { success: false, message: 'Failed to remove instructor' }
  }
}

/**
 * Delete a teacher-created course
 */
export const deleteTeacherCourse = (courseId) => {
  try {
    const courses = getAllCourses(true) // Include pending courses
    const filtered = courses.filter(c => c.id !== courseId)
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(filtered))
    
    // Also remove instructor assignment if exists
    removeInstructorFromCourse(courseId)
    
    return { success: true }
  } catch (error) {
    console.error('Error deleting course:', error)
    return { success: false, message: 'Failed to delete course' }
  }
}

