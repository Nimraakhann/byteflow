// Student-Teacher Management Utility
// Manages relationships between teachers and students, Zoom links, and communications

import { createNotification } from './notifications'
import { getAllCourses } from './courseManagement'
import { coursesData } from '../pages/Training/coursesData'

const ZOOM_LINKS_KEY = 'course_zoom_links'
const STUDENT_TEACHER_RELATIONS_KEY = 'student_teacher_relations'
const TEACHER_MESSAGES_KEY = 'teacher_messages'

/**
 * Get all Zoom links for courses
 */
export const getZoomLinks = () => {
  try {
    const links = localStorage.getItem(ZOOM_LINKS_KEY)
    return links ? JSON.parse(links) : {}
  } catch (error) {
    console.error('Error reading Zoom links:', error)
    return {}
  }
}

/**
 * Set Zoom link for a course
 */
export const setZoomLink = (courseId, zoomLink, meetingId = '', password = '', date = '', time = '') => {
  try {
    const links = getZoomLinks()
    links[courseId] = {
      zoomLink,
      meetingId,
      password,
      date,
      time,
      updatedAt: new Date().toISOString()
    }
    localStorage.setItem(ZOOM_LINKS_KEY, JSON.stringify(links))
    return { success: true }
  } catch (error) {
    console.error('Error setting Zoom link:', error)
    return { success: false, message: 'Failed to save Zoom link' }
  }
}

/**
 * Get Zoom link for a specific course
 */
export const getZoomLink = (courseId) => {
  try {
    const links = getZoomLinks()
    return links[courseId] || null
  } catch (error) {
    console.error('Error getting Zoom link:', error)
    return null
  }
}

/**
 * Get all students enrolled in courses taught by a teacher
 */
export const getTeacherStudents = (teacherId) => {
  try {
    const assignments = JSON.parse(localStorage.getItem('course_instructors') || '{}')
    const teacherCourses = JSON.parse(localStorage.getItem('teacher_courses') || '[]')
    const users = JSON.parse(localStorage.getItem('user_data') || '[]')
    
    const teacherCourseIds = new Set()

    Object.entries(assignments).forEach(([courseId, assignment]) => {
      if (String(assignment.teacherId) === String(teacherId)) {
        teacherCourseIds.add(parseInt(courseId))
      }
    })

    teacherCourses.forEach(course => {
      if (String(course.createdBy) === String(teacherId)) {
        teacherCourseIds.add(parseInt(course.id))
      }
    })

    if (teacherCourseIds.size === 0) return []

    const userLookup = new Map(users.map(user => [String(user.id), user]))
    const students = []
    const seen = new Set()

    teacherCourseIds.forEach(courseId => {
      const courseStudents = getCourseStudents(courseId)
      courseStudents.forEach(student => {
        if (student.enrollmentStatus !== 'active') return
        if (student.isCompleted || (student.progress || 0) >= 100) return

        const studentId = student.studentId
        const key = `${courseId}_${studentId}`
        if (seen.has(key)) return
        seen.add(key)

        const user = userLookup.get(String(studentId))

        students.push({
          studentId,
          courseId,
          enrolledDate: student.enrolledDate,
          enrollmentStatus: 'active',
          progress: student.progress || 0,
          email: student.email || user?.email || 'student@example.com',
          name: student.name || user?.name || 'Student'
        })
      })
    })

    return students
  } catch (error) {
    console.error('Error getting teacher students:', error)
    return []
  }
}

/**
 * Get students for a specific course (includes both active and completed)
 */
export const getCourseStudents = (courseId) => {
  try {
    const enrollments = localStorage.getItem('student_enrollments')
    const allEnrollments = enrollments ? JSON.parse(enrollments) : []
    
    // Include all students with active status (completed courses still have active status)
    return allEnrollments
      .filter(e => e.courseId === parseInt(courseId) && (e.status === 'active' || e.status === 'completed'))
      .map(enrollment => ({
        studentId: enrollment.studentId || `student_${enrollment.courseId}`,
        courseId: enrollment.courseId,
        enrolledDate: enrollment.enrolledDate,
        enrollmentStatus: enrollment.status,
        progress: enrollment.progress || 0,
        email: enrollment.email || 'student@example.com',
        name: enrollment.studentName || 'Student',
        isCompleted: (enrollment.progress || 0) >= 100
      }))
  } catch (error) {
    console.error('Error getting course students:', error)
    return []
  }
}

/**
 * Send message/notification to students
 */
export const sendMessageToStudents = (teacherId, courseId, studentIds, message, messageType = 'info', date = '', time = '', teacherName = '', replyTo = null) => {
  try {
    const messages = localStorage.getItem(TEACHER_MESSAGES_KEY)
    const allMessages = messages ? JSON.parse(messages) : []
    
    const newMessages = studentIds.map(studentId => ({
      id: Date.now() + Math.random(),
      teacherId,
      teacherName: teacherName || 'Instructor',
      courseId,
      studentId,
      message,
      messageType, // 'info', 'zoom_link', 'announcement', 'reminder'
      date,
      time,
      sentAt: new Date().toISOString(),
      read: false,
      direction: 'teacher_to_student', // Direction: teacher to student
      replyTo: replyTo || null // Link to original message if this is a reply
    }))
    
    allMessages.push(...newMessages)
    localStorage.setItem(TEACHER_MESSAGES_KEY, JSON.stringify(allMessages))
    
    return { success: true, messages: newMessages }
  } catch (error) {
    console.error('Error sending message:', error)
    return { success: false, message: 'Failed to send message' }
  }
}

/**
 * Get messages for a student (incoming from teachers)
 */
export const getStudentMessages = (studentId) => {
  try {
    const messages = localStorage.getItem(TEACHER_MESSAGES_KEY)
    const allMessages = messages ? JSON.parse(messages) : []
    
    // Filter by exact studentId match and direction teacher_to_student
    return allMessages
      .filter(m => String(m.studentId) === String(studentId) && 
                   (m.direction === 'teacher_to_student' || !m.direction)) // Support old messages without direction
      .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
  } catch (error) {
    console.error('Error getting student messages:', error)
    return []
  }
}

/**
 * Get messages sent by a student (outgoing to teachers)
 */
export const getStudentOutgoingMessages = (studentId) => {
  try {
    const messages = localStorage.getItem(TEACHER_MESSAGES_KEY)
    const allMessages = messages ? JSON.parse(messages) : []
    
    // Filter by studentId and direction student_to_teacher
    return allMessages
      .filter(m => String(m.studentId) === String(studentId) && m.direction === 'student_to_teacher')
      .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
  } catch (error) {
    console.error('Error getting student outgoing messages:', error)
    return []
  }
}

/**
 * Mark message as read
 */
export const markMessageAsRead = (messageId) => {
  try {
    const messages = localStorage.getItem(TEACHER_MESSAGES_KEY)
    const allMessages = messages ? JSON.parse(messages) : []
    
    const updated = allMessages.map(msg => 
      msg.id === messageId ? { ...msg, read: true } : msg
    )
    
    localStorage.setItem(TEACHER_MESSAGES_KEY, JSON.stringify(updated))
    return { success: true }
  } catch (error) {
    console.error('Error marking message as read:', error)
    return { success: false }
  }
}

/**
 * Dismiss/delete a message (for simple messages like info, announcement, reminder)
 */
export const dismissMessage = (messageId) => {
  try {
    const messages = localStorage.getItem(TEACHER_MESSAGES_KEY)
    const allMessages = messages ? JSON.parse(messages) : []
    
    // Remove the message with the given ID
    const updated = allMessages.filter(msg => msg.id !== messageId)
    
    localStorage.setItem(TEACHER_MESSAGES_KEY, JSON.stringify(updated))
    return { success: true }
  } catch (error) {
    console.error('Error dismissing message:', error)
    return { success: false }
  }
}

/**
 * Send Zoom link to students
 */
export const sendZoomLinkToStudents = (teacherId, courseId, studentIds, zoomLink, meetingId = '', password = '', date = '', time = '', teacherName = '') => {
  // Validate that date and time are provided (required)
  if (!date || !time) {
    return { success: false, message: 'Meeting date and time are required' }
  }
  
  // Save the Zoom link
  setZoomLink(courseId, zoomLink, meetingId, password, date, time)
  
  // Get course name
  const allCourses = [...coursesData, ...getAllCourses()]
  const course = allCourses.find(c => c.id === parseInt(courseId))
  const courseName = course ? course.title : 'Course'
  
  // Build message with date/time (required fields)
  let message = `Zoom Meeting Link:\n${zoomLink}`
  if (meetingId) {
    message += `\nMeeting ID: ${meetingId}`
  }
  if (password) {
    message += `\nPassword: ${password}`
  }
  message += `\n\nDate: ${date}`
  message += `\nTime: ${time}`
  
  // Create notifications for each student
  studentIds.forEach(studentId => {
    let notificationTitle = `Zoom Meeting: ${courseName}`
    let notificationMessage = `Join the Zoom meeting for ${courseName} on ${date} at ${time}`
    
    createNotification({
      userId: studentId,
      type: 'zoom_link',
      title: notificationTitle,
      message: notificationMessage,
      data: {
        courseId,
        courseName,
        zoomLink,
        meetingId,
        password,
        date,
        time
      }
    })
  })
  
  return sendMessageToStudents(teacherId, courseId, studentIds, message, 'zoom_link', date, time, teacherName)
}

/**
 * Get courses taught by a teacher
 */
export const getTeacherCourses = (teacherId) => {
  try {
    // Get assigned courses
    const instructorAssignments = localStorage.getItem('course_instructors')
    const assignments = instructorAssignments ? JSON.parse(instructorAssignments) : {}
    
    // Get created courses
    const teacherCourses = localStorage.getItem('teacher_courses')
    const courses = teacherCourses ? JSON.parse(teacherCourses) : []
    
    const assignedCourseIds = Object.keys(assignments)
      .filter(courseId => assignments[courseId].teacherId === teacherId)
      .map(id => parseInt(id))
    
    const createdCourseIds = courses
      .filter(c => c.createdBy === teacherId)
      .map(c => c.id)
    
    return [...new Set([...assignedCourseIds, ...createdCourseIds])]
  } catch (error) {
    console.error('Error getting teacher courses:', error)
    return []
  }
}

/**
 * Send message from student to teacher
 */
export const sendMessageToTeacher = (studentId, courseId, teacherId, message, studentName = '', replyTo = null) => {
  try {
    const messages = localStorage.getItem(TEACHER_MESSAGES_KEY)
    const allMessages = messages ? JSON.parse(messages) : []
    
    const newMessage = {
      id: Date.now() + Math.random(),
      studentId,
      studentName: studentName || 'Student',
      teacherId,
      courseId,
      message,
      messageType: 'student_message', // Type for student messages
      sentAt: new Date().toISOString(),
      read: false,
      direction: 'student_to_teacher', // Direction: student to teacher
      replyTo: replyTo || null // Link to original message if this is a reply
    }
    
    allMessages.push(newMessage)
    localStorage.setItem(TEACHER_MESSAGES_KEY, JSON.stringify(allMessages))
    
    return { success: true, message: newMessage }
  } catch (error) {
    console.error('Error sending message to teacher:', error)
    return { success: false, message: 'Failed to send message' }
  }
}

/**
 * Get messages for a teacher (from students)
 */
export const getTeacherMessages = (teacherId) => {
  try {
    const messages = localStorage.getItem(TEACHER_MESSAGES_KEY)
    const allMessages = messages ? JSON.parse(messages) : []
    
    // Filter by teacherId and direction student_to_teacher
    return allMessages
      .filter(m => String(m.teacherId) === String(teacherId) && m.direction === 'student_to_teacher')
      .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
  } catch (error) {
    console.error('Error getting teacher messages:', error)
    return []
  }
}

/**
 * Mark teacher message as read (for messages from students)
 */
export const markTeacherMessageAsRead = (messageId) => {
  try {
    const messages = localStorage.getItem(TEACHER_MESSAGES_KEY)
    const allMessages = messages ? JSON.parse(messages) : []
    
    const updated = allMessages.map(msg => 
      msg.id === messageId ? { ...msg, read: true } : msg
    )
    
    localStorage.setItem(TEACHER_MESSAGES_KEY, JSON.stringify(updated))
    return { success: true }
  } catch (error) {
    console.error('Error marking teacher message as read:', error)
    return { success: false }
  }
}

/**
 * Get teacher for a course (to find who to send message to)
 */
export const getCourseTeacher = (courseId) => {
  try {
    // Check instructor assignments
    const instructorAssignments = localStorage.getItem('course_instructors')
    const assignments = instructorAssignments ? JSON.parse(instructorAssignments) : {}
    const assignment = assignments[courseId]
    
    if (assignment && assignment.teacherId) {
      return {
        teacherId: assignment.teacherId,
        teacherName: assignment.teacherName || 'Instructor'
      }
    }
    
    // Check teacher-created courses
    const teacherCourses = localStorage.getItem('teacher_courses')
    const courses = teacherCourses ? JSON.parse(teacherCourses) : []
    const course = courses.find(c => c.id === parseInt(courseId))
    
    if (course && course.createdBy) {
      return {
        teacherId: course.createdBy,
        teacherName: course.teacherName || 'Instructor'
      }
    }
    
    return null
  } catch (error) {
    console.error('Error getting course teacher:', error)
    return null
  }
}

/**
 * Update student enrollment info with student details
 */
export const updateEnrollmentWithStudentInfo = (courseId, studentId, studentInfo) => {
  try {
    const enrollments = localStorage.getItem('student_enrollments')
    const allEnrollments = enrollments ? JSON.parse(enrollments) : []
    
    const updated = allEnrollments.map(enrollment => {
      if (enrollment.courseId === parseInt(courseId) && enrollment.studentId === studentId) {
        return {
          ...enrollment,
          studentId,
          email: studentInfo.email || enrollment.email,
          studentName: studentInfo.name || enrollment.studentName,
          phone: studentInfo.phone || enrollment.phone
        }
      }
      return enrollment
    })
    
    localStorage.setItem('student_enrollments', JSON.stringify(updated))
    return { success: true }
  } catch (error) {
    console.error('Error updating enrollment:', error)
    return { success: false }
  }
}

