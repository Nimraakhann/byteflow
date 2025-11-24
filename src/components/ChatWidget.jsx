import React, { useState, useEffect, useRef, useMemo } from 'react'
import { getCurrentUser } from '../utils/auth'
import { 
  getStudentMessages, 
  getStudentOutgoingMessages, 
  sendMessageToTeacher,
  getCourseTeacher,
  getTeacherMessages,
  sendMessageToStudents,
  markMessageAsRead,
  markTeacherMessageAsRead,
  getCourseStudents,
  getTeacherCourses
} from '../utils/studentTeacherManagement'
import { getAllCourses } from '../utils/courseManagement'
import { coursesData } from '../pages/Training/coursesData'
import { getEnrolledCourses } from '../utils/courseEnrollment'

function ChatWidget({ userType = 'student' }) {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [selectedCourse, setSelectedCourse] = useState(null)
  const [chatMessages, setChatMessages] = useState({})
  const [newMessage, setNewMessage] = useState('')
  const [teacherActiveStudents, setTeacherActiveStudents] = useState([])
  const messagesEndRef = useRef(null)
  const messagesContainerRef = useRef(null)
  const currentUser = useMemo(() => getCurrentUser(), [])

  // Load messages based on user type
  const teacherId = currentUser?.id || '1'

  const getActiveTeacherStudents = () => {
    try {
      if (!currentUser) return []
      const courseIds = getTeacherCourses(teacherId) || []
      const seen = new Set()
      const students = []

      courseIds.forEach(courseId => {
        const courseStudents = getCourseStudents(courseId) || []
        courseStudents.forEach(student => {
          if (student.enrollmentStatus !== 'active') return
          const isCompleted = student.isCompleted || (student.progress || 0) >= 100
          if (isCompleted) return
          const key = `${courseId}_${student.studentId}`
          if (seen.has(key)) return
          seen.add(key)

          students.push({
            studentId: student.studentId,
            courseId,
            name: student.name || 'Student',
            progress: student.progress || 0,
            isCompleted: false
          })
        })
      })

      return students
    } catch (error) {
      console.error('Error collecting teacher students for chat:', error)
      return []
    }
  }

  const loadMessages = () => {
    if (!currentUser) return

    try {
      if (userType === 'student') {
        const studentId = currentUser.id || '1'
        let studentMessages = getStudentMessages(studentId)
        const outgoing = getStudentOutgoingMessages(studentId)
        
        // Get enrolled courses to check completion status
        const enrolledCourses = getEnrolledCourses()
        const courseCompletionMap = new Map()
        enrolledCourses.forEach(enrollment => {
          const courseId = String(enrollment.courseId)
          const progressValue = typeof enrollment.progress === 'number' 
            ? enrollment.progress 
            : parseFloat(enrollment.progress || '0')
          const isCompleted = !isNaN(progressValue) && progressValue >= 100
          courseCompletionMap.set(courseId, {
            isCompleted: isCompleted,
            status: enrollment.status
          })
        })
        
        // Filter expired messages
        const now = new Date()
        studentMessages = studentMessages.filter(msg => {
          if (msg.messageType === 'zoom_link' && msg.date && msg.time) {
            try {
              const [year, month, day] = msg.date.split('-').map(Number)
              const [hours, minutes] = msg.time.split(':').map(Number)
              const msgDateTime = new Date(year, month - 1, day, hours, minutes)
              return msgDateTime >= now
            } catch (e) {
              return true
            }
          }
          return true
        })

        // Group by course, but filter out completed courses
        const allMessages = [...studentMessages, ...outgoing]
        const grouped = {}
        allMessages.forEach(msg => {
          // Use string keys for consistency (JavaScript object keys are always strings)
          const courseId = String(msg.courseId)
          const courseStatus = courseCompletionMap.get(courseId)
          
          // Only include messages from non-completed courses
          // If course status doesn't exist, exclude it (course might not be enrolled anymore)
          if (!courseStatus || courseStatus.isCompleted) {
            return
          }
          
          if (!grouped[courseId]) {
            grouped[courseId] = []
          }
          grouped[courseId].push(msg)
        })

        // Final cleanup: Remove any groups that belong to completed courses
        Object.keys(grouped).forEach(courseId => {
          const courseStatus = courseCompletionMap.get(courseId)
          if (!courseStatus || courseStatus.isCompleted) {
            delete grouped[courseId]
            return
          }
          grouped[courseId].sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt))
        })

        setChatMessages(grouped)
        // Filter messages to exclude completed courses
        const activeMessages = studentMessages.filter(msg => {
          const courseId = String(msg.courseId)
          const courseStatus = courseCompletionMap.get(courseId)
          return courseStatus && !courseStatus.isCompleted
        })
        setMessages(activeMessages)
        setUnreadCount(activeMessages.filter(m => !m.read).length)

        // Auto-select first course with messages (only non-completed courses)
        if (!selectedCourse && Object.keys(grouped).length > 0) {
          const firstCourseId = Object.keys(grouped)[0]
          // Store as number for the state, but access with string key
          setSelectedCourse(parseInt(firstCourseId))
        }
      } else {
        // Teacher
        const studentMessages = getTeacherMessages(teacherId)
        
        // Get all enrolled students to check completion status
        const allEnrolledStudents = new Map()
        let teacherSentMessages = []
        try {
          // First, get all courses from both incoming and outgoing messages
          const allMessages = JSON.parse(localStorage.getItem('teacher_messages') || '[]')
          teacherSentMessages = allMessages.filter(m => 
            String(m.teacherId) === String(teacherId) && 
            (m.direction === 'teacher_to_student' || !m.direction)
          )
          
          // Cache student completion status by courseId_studentId
          const allCourses = new Set()
          studentMessages.forEach(msg => {
            if (msg.courseId) allCourses.add(parseInt(msg.courseId))
          })
          teacherSentMessages.forEach(msg => {
            if (msg.courseId) allCourses.add(parseInt(msg.courseId))
          })
          
          allCourses.forEach(courseId => {
            const enrolledStudents = getCourseStudents(courseId)
            enrolledStudents.forEach(student => {
              const normalizedCourseId = String(courseId)
              const normalizedStudentId = String(student.studentId)
              const key = `${normalizedCourseId}_${normalizedStudentId}`
              allEnrolledStudents.set(key, {
                isCompleted: student.isCompleted || (student.progress || 0) >= 100
              })
            })
          })
        } catch (error) {
          console.error('Error checking student completion status:', error)
        }
        
        // Group by courseId_studentId, but filter out completed students
        // Include messages if student is NOT completed (or if status can't be verified, include anyway)
        const grouped = {}
        studentMessages.forEach(msg => {
          if (!msg || !msg.courseId || !msg.studentId) return
          const normalizedCourseId = String(msg.courseId)
          const normalizedStudentId = String(msg.studentId)
          const key = `${normalizedCourseId}_${normalizedStudentId}`
          const studentStatus = allEnrolledStudents.get(key)
          // Only exclude if student status exists AND is completed
          // If status doesn't exist, include the message (might be valid)
          if (studentStatus && studentStatus.isCompleted) {
            return
          }
          if (!grouped[key]) {
            grouped[key] = []
          }
          grouped[key].push(msg)
        })

        // Also get teacher's sent messages, but filter out completed students
        // (teacherSentMessages already loaded above for completion checking)

        teacherSentMessages.forEach(msg => {
          if (!msg || !msg.courseId || !msg.studentId) return
          const normalizedCourseId = String(msg.courseId)
          const normalizedStudentId = String(msg.studentId)
          const key = `${normalizedCourseId}_${normalizedStudentId}`
          const studentStatus = allEnrolledStudents.get(key)
          // Only exclude if student status exists AND is completed
          // If status doesn't exist, include the message (might be valid)
          if (studentStatus && studentStatus.isCompleted) {
            return
          }
          if (!grouped[key]) {
            grouped[key] = []
          }
          grouped[key].push(msg)
        })

        // Final cleanup: Remove any groups that belong to completed students
        Object.keys(grouped).forEach(key => {
          const studentStatus = allEnrolledStudents.get(key)
          // Only remove if student status exists AND is completed
          if (studentStatus && studentStatus.isCompleted) {
            delete grouped[key]
            return
          }
          // Sort messages by sentAt time
          if (grouped[key] && Array.isArray(grouped[key])) {
            grouped[key].sort((a, b) => {
              const timeA = a.sentAt ? new Date(a.sentAt).getTime() : 0
              const timeB = b.sentAt ? new Date(b.sentAt).getTime() : 0
              return timeA - timeB
            })
          }
        })

        setChatMessages(grouped)
        // Filter unread count to exclude completed students
        const activeUnreadMessages = studentMessages.filter(m => {
          if (!m || !m.courseId || !m.studentId) return false
          const key = `${String(m.courseId)}_${String(m.studentId)}`
          const studentStatus = allEnrolledStudents.get(key)
          // Only exclude if student status exists AND is completed
          return !studentStatus || !studentStatus.isCompleted
        })
        setMessages(activeUnreadMessages)
        setUnreadCount(activeUnreadMessages.filter(m => m && !m.read).length)

        try {
          const activeStudents = getActiveTeacherStudents()
          setTeacherActiveStudents(activeStudents)
        } catch (error) {
          console.error('Error loading teacher students for chat:', error)
          setTeacherActiveStudents([])
        }

        // Auto-select first chat with messages (only active students)
        if (!selectedCourse && Object.keys(grouped).length > 0) {
          setSelectedCourse(Object.keys(grouped)[0])
        }
      }
    } catch (error) {
      console.error('Error loading messages:', error)
    }
  }

  useEffect(() => {
    loadMessages()
    const interval = setInterval(loadMessages, 5000)
    return () => clearInterval(interval)
  }, [currentUser?.id, userType])

  // Reload messages when course selection changes to ensure we have the latest data
  useEffect(() => {
    if (selectedCourse && currentUser) {
      // Small delay to ensure state is updated
      const timer = setTimeout(() => {
        loadMessages()
      }, 100)
      return () => clearTimeout(timer)
    }
  }, [selectedCourse])

  // Track if user is manually scrolling
  const [isUserScrolling, setIsUserScrolling] = useState(false)
  const scrollTimeoutRef = useRef(null)

  // Handle scroll events
  const handleScroll = () => {
    setIsUserScrolling(true)
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current)
    }
    scrollTimeoutRef.current = setTimeout(() => {
      setIsUserScrolling(false)
    }, 1000)
  }

  // Auto-scroll to bottom only when:
  // 1. New messages arrive (and user isn't manually scrolling)
  // 2. Course selection changes
  // 3. Chat window opens
  useEffect(() => {
    if (messagesContainerRef.current && isOpen && selectedCourse) {
      const container = messagesContainerRef.current
      const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 150
      
      // Only auto-scroll if user is near bottom (within 150px) or it's a new course selection
      if (isNearBottom) {
        // Use requestAnimationFrame for smoother scrolling
        requestAnimationFrame(() => {
          if (messagesContainerRef.current && !isUserScrolling) {
            messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight
          }
        })
      }
    }
  }, [chatMessages, selectedCourse, isOpen, isUserScrolling])

  // Scroll to bottom when course changes or window opens
  useEffect(() => {
    if (messagesContainerRef.current && isOpen && selectedCourse) {
      requestAnimationFrame(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight
        }
      })
    }
  }, [selectedCourse, isOpen])

  const handleSendMessage = () => {
    if (!newMessage.trim() || newMessage.trim().length < 5) {
      return
    }

    if (userType === 'student') {
      if (!selectedCourse) return
      const enrollment = getEnrolledCourses().find(e => Number(e.courseId) === Number(selectedCourse))
      const progressValue = enrollment && typeof enrollment.progress === 'number'
        ? enrollment.progress
        : parseFloat(enrollment?.progress || '0')
      if (!enrollment || progressValue >= 100 || enrollment.status === 'completed') {
        alert('This course has been completed. Messaging is no longer available.')
        setSelectedCourse(null)
        return
      }
      const studentId = currentUser.id || '1'
      const studentName = currentUser.name || 'Student'
      const teacher = getCourseTeacher(selectedCourse)

      if (teacher) {
        const result = sendMessageToTeacher(
          studentId,
          selectedCourse,
          teacher.teacherId,
          newMessage,
          studentName
        )
        if (result.success) {
          setNewMessage('')
          loadMessages()
          // Scroll to bottom after sending (always scroll when user sends)
          requestAnimationFrame(() => {
            setTimeout(() => {
              if (messagesContainerRef.current) {
                messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight
              }
            }, 100)
          })
        }
      }
    } else {
      // Teacher
      if (!selectedCourse) return
      const [courseId, studentId] = selectedCourse.split('_')
      const teacherId = currentUser.id || '1'
      const teacherName = currentUser.name || 'Teacher'

      // Verify the student is actually enrolled in the course
      try {
        const enrolledStudents = getCourseStudents(parseInt(courseId))
        const student = enrolledStudents.find(s => String(s.studentId) === String(studentId))
        
        if (!student) {
          alert('Error: Student not found in course enrollment. Please refresh and try again.')
          console.error('Student not enrolled:', { courseId, studentId, enrolledStudents })
          return
        }

        if (student.isCompleted || (student.progress || 0) >= 100) {
          alert('This student has completed the course. Messaging is no longer available.')
          setSelectedCourse(null)
          return
        }

        // Use the actual studentId from enrollment to ensure correctness
        const actualStudentId = student.studentId

        const result = sendMessageToStudents(
          teacherId,
          parseInt(courseId),
          [actualStudentId], // Use actual studentId from enrollment
          newMessage,
          teacherName,
          'info'
        )
        if (result.success) {
          setNewMessage('')
          loadMessages()
          // Scroll to bottom after sending (always scroll when user sends)
          requestAnimationFrame(() => {
            setTimeout(() => {
              if (messagesContainerRef.current) {
                messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight
              }
            }, 100)
          })
        } else {
          alert('Failed to send message. Please try again.')
        }
      } catch (error) {
        console.error('Error sending message:', error)
        alert('Error sending message. Please try again.')
      }
    }
  }

  const handleMarkAsRead = (messageId) => {
    if (userType === 'student') {
      markMessageAsRead(messageId)
    } else {
      markTeacherMessageAsRead(messageId)
    }
    loadMessages()
  }

  // Track which chats we've already marked as read to avoid infinite loops
  const markedAsReadRef = useRef(new Set())
  const lastSelectedCourseRef = useRef(null)

  // Calculate currentChatKey early
  // For students: convert to string to match the courseId keys in chatMessages (JS object keys are strings)
  // For teachers: use the string key format (courseId_studentId)
  const currentChatKey = userType === 'student' 
    ? (selectedCourse ? String(selectedCourse) : null)
    : (selectedCourse ? selectedCourse : null)

  // Auto-mark all unread messages as read when a chat is opened or course changes
  useEffect(() => {
    // Only run when chat is opened and a course is selected
    if (!isOpen || !selectedCourse || !currentChatKey) {
      return
    }

    // Check if chatMessages has been loaded
    if (!chatMessages || !chatMessages[currentChatKey]) {
      return
    }

    const chatKey = currentChatKey
    const courseChanged = lastSelectedCourseRef.current !== selectedCourse
    
    // Reset tracking when course changes
    if (courseChanged) {
      markedAsReadRef.current.clear()
      lastSelectedCourseRef.current = selectedCourse
    }
    
    // Skip if we've already marked this chat as read
    if (markedAsReadRef.current.has(chatKey)) {
      return
    }

    const messages = chatMessages[chatKey]
    if (!messages || !Array.isArray(messages)) {
      return
    }

    const unreadMessages = messages.filter(msg => {
      if (!msg) return false
      if (userType === 'student') {
        return (msg.direction === 'teacher_to_student' || !msg.direction) && !msg.read
      } else {
        return msg.direction === 'student_to_teacher' && !msg.read
      }
    })

    // Mark all unread messages as read
    if (unreadMessages.length > 0) {
      unreadMessages.forEach(msg => {
        if (msg && msg.id) {
          try {
            if (userType === 'student') {
              markMessageAsRead(msg.id)
            } else {
              markTeacherMessageAsRead(msg.id)
            }
          } catch (error) {
            console.error('Error marking message as read:', error)
          }
        }
      })
      // Mark this chat as processed
      markedAsReadRef.current.add(chatKey)
      // Reload messages to update the UI and unread count
      setTimeout(() => {
        try {
          loadMessages()
        } catch (error) {
          console.error('Error reloading messages:', error)
        }
      }, 100)
    } else {
      // No unread messages, still mark as processed
      markedAsReadRef.current.add(chatKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCourse, isOpen, currentChatKey, userType])

  const normalizeUrl = (url) => {
    if (!url) return ''
    url = url.trim()
    if (url.match(/^https?:\/\//i)) return url
    if (url.match(/^[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9]*\.[a-zA-Z]{2,}/)) {
      return `https://${url}`
    }
    return url
  }

  const renderMessageWithLinks = (text) => {
    if (!text || typeof text !== 'string') return ''
    const urlRegex = /(https?:\/\/[^\s\n]+|[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9]*\.[a-zA-Z]{2,}[^\s\n]*)/g
    const parts = text.split(urlRegex)
    
    return parts.map((part, index) => {
      if (part && part.match(urlRegex)) {
        const normalizedUrl = normalizeUrl(part)
        return (
          <a
            key={index}
            href={normalizedUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            style={{
              color: '#0d6efd',
              textDecoration: 'underline',
              wordBreak: 'break-all',
              cursor: 'pointer',
              fontWeight: '500'
            }}
          >
            {part}
          </a>
        )
      }
      return <span key={index}>{part || ''}</span>
    })
  }

  // Get course name
  const getCourseName = (courseId) => {
    try {
      const teacherCourses = getAllCourses()
      const allCourses = [...coursesData, ...(teacherCourses || [])]
      const course = allCourses.find(c => c && c.id === parseInt(courseId))
      return course && course.title ? course.title : 'Unknown Course'
    } catch (error) {
      return 'Unknown Course'
    }
  }

  // Get available courses for student
  const getAvailableCourses = () => {
    if (userType !== 'student') return []
    try {
      const enrolled = getEnrolledCourses()
      const teacherCourses = getAllCourses()
      const allCourses = [...coursesData, ...teacherCourses]
      
      return enrolled
        .filter(e => {
          const statusAllowed = e.status === 'active' || !e.status
          const progressValue = typeof e.progress === 'number' ? e.progress : parseFloat(e.progress || '0')
          const isCompleted = !isNaN(progressValue) && progressValue >= 100
          return statusAllowed && !isCompleted
        })
        .map(e => {
          const course = allCourses.find(c => c.id === e.courseId)
          return course ? { id: course.id, title: course.title } : null
        })
        .filter(c => c !== null)
    } catch (error) {
      return []
    }
  }

  // Get available chats for teacher
  const getAvailableChats = () => {
    if (userType !== 'teacher') return []
    
    const conversations = Object.keys(chatMessages)
      .map(key => {
        const [courseId, studentId] = key.split('_')
        const courseName = getCourseName(courseId)
        const msgs = chatMessages[key]
        const lastMsg = msgs[msgs.length - 1]
        
        // Get actual student name from enrollment data - only show enrolled students
        let studentName = null
        let isEnrolled = false
        let studentRecord = null
        try {
          const enrolledStudents = getCourseStudents(parseInt(courseId))
          studentRecord = enrolledStudents.find(s => String(s.studentId) === String(studentId))
          if (studentRecord && studentRecord.name) {
            studentName = studentRecord.name
            isEnrolled = true
          }
        } catch (error) {
          console.error('Error getting student name:', error)
        }
        
        // Only include chats for enrolled students, or if we can't verify enrollment, use message data
        if (!isEnrolled && lastMsg?.studentName) {
          // Fallback: check if this is a valid student message
          if (lastMsg.direction === 'student_to_teacher') {
            studentName = lastMsg.studentName
            isEnrolled = true // Assume enrolled if they sent a message
          }
        }
        
        // Only return if we found a valid enrolled student who is NOT completed
        if (isEnrolled && studentName) {
          // Check completion status - exclude if completed
          const isCompleted = studentRecord && (
            studentRecord.isCompleted || 
            (studentRecord.progress && parseFloat(studentRecord.progress) >= 100)
          )
          if (isCompleted) {
            return null
          }
          return { key, courseId, studentId, courseName, studentName }
        }
        return null
      })
      .filter(item => item !== null) // Remove null entries

    const baseStudents = (teacherActiveStudents && teacherActiveStudents.length > 0)
      ? teacherActiveStudents
      : getActiveTeacherStudents()

    // Add active students (without existing chats) so teacher can start a new conversation
    baseStudents.forEach(student => {
      const key = `${student.courseId}_${student.studentId}`
      const alreadyExists = conversations.some(chat => chat.key === key)
      if (!alreadyExists) {
        conversations.push({
          key,
          courseId: student.courseId,
          studentId: student.studentId,
          courseName: getCourseName(student.courseId),
          studentName: student.name || 'Student'
        })
      }
    })

    return conversations
  }

  const availableCourses = useMemo(() => (
    userType === 'student' ? getAvailableCourses() : getAvailableChats()
  ), [userType, chatMessages, teacherActiveStudents])

  // Ensure selected course/chat remains valid (clears when course completes)
  useEffect(() => {
    if (!selectedCourse) {
      return
    }

    if (userType === 'student') {
      const stillAvailable = availableCourses.some(course => String(course.id) === String(selectedCourse))
      if (!stillAvailable) {
        setSelectedCourse(null)
      }
    } else {
      if (!availableCourses.length) {
        return
      }
      const stillAvailable = availableCourses.some(chat => chat.key === selectedCourse)
      if (!stillAvailable) {
        setSelectedCourse(null)
      }
    }
  }, [availableCourses, selectedCourse, userType])

  const isMessagingAllowed = Boolean(selectedCourse)

  return (
    <>
      {/* Floating Chat Button */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: 'fixed',
          bottom: '90px',
          right: '20px',
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #c85716 0%, #ff6b35 100%)',
          boxShadow: '0 4px 12px rgba(200, 87, 22, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          zIndex: 1000,
          transition: 'transform 0.2s, box-shadow 0.2s',
          border: '3px solid #ffffff'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.1)'
          e.currentTarget.style.boxShadow = '0 6px 16px rgba(200, 87, 22, 0.5)'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)'
          e.currentTarget.style.boxShadow = '0 4px 12px rgba(200, 87, 22, 0.4)'
        }}
      >
        <i className="bi bi-chat-dots" style={{ fontSize: '24px', color: '#ffffff' }}></i>
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-5px',
              right: '-5px',
              backgroundColor: '#dc3545',
              color: '#ffffff',
              borderRadius: '50%',
              width: '24px',
              height: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.75rem',
              fontWeight: '600',
              border: '2px solid #ffffff'
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </div>

      {/* Chat Window */}
      {isOpen && (
        <div
          style={{
            position: 'fixed',
            bottom: '156px',
            right: '20px',
            width: '320px',
            maxWidth: 'calc(100vw - 32px)',
            height: 'min(520px, calc(100vh - 180px))',
            maxHeight: 'calc(100vh - 140px)',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 1001,
            overflow: 'hidden',
            border: '1px solid #e9ecef'
          }}
        >
          {/* Header */}
          <div
            style={{
              background: 'linear-gradient(135deg, #c85716 0%, #ff6b35 100%)',
              padding: '1rem 1.25rem',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderRadius: '16px 16px 0 0'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1 }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(255,255,255,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <i className="bi bi-chat-dots" style={{ fontSize: '20px' }}></i>
              </div>
              <div>
                <div style={{ fontWeight: '600', fontSize: '1rem' }}>
                  {userType === 'student' ? 'Chat with Teacher' : 'Messages'}
                </div>
                <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>
                  {unreadCount > 0 ? `${unreadCount} new message${unreadCount > 1 ? 's' : ''}` : 'We reply immediately'}
                </div>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#ffffff',
                fontSize: '1.25rem',
                cursor: 'pointer',
                padding: '0.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <i className="bi bi-chevron-down"></i>
            </button>
          </div>

          {/* Course/Chat Selection */}
          <div style={{ padding: '0.75rem', borderBottom: '1px solid #e9ecef' }}>
            <select
              value={selectedCourse ? String(selectedCourse) : ''}
              onChange={(e) => {
                const value = e.target.value
                if (!value) {
                  setSelectedCourse(null)
                  return
                }
                // For students, convert to number; for teachers, keep as string
                setSelectedCourse(userType === 'student' ? parseInt(value) : value)
              }}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid #dee2e6',
                borderRadius: '8px',
                fontSize: '0.9rem',
                backgroundColor: '#ffffff'
              }}
            >
              <option value="">Select {userType === 'student' ? 'course' : 'a student'}...</option>
              {availableCourses.map(item => (
                <option key={userType === 'student' ? item.id : item.key} value={userType === 'student' ? item.id : item.key}>
                  {userType === 'student' ? item.title : `${item.courseName} - ${item.studentName}`}
                </option>
              ))}
            </select>
          </div>

          {/* Messages Area */}
          <div
            ref={messagesContainerRef}
            onScroll={handleScroll}
            style={{
              flex: 1,
              overflowY: 'auto',
              overflowX: 'hidden',
              padding: '1rem',
              backgroundColor: '#f8f9fa',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              minHeight: 0, // Critical for flex scrolling
              maxHeight: '100%', // Ensure it doesn't exceed container
              WebkitOverflowScrolling: 'touch', // Smooth scrolling on iOS
              overscrollBehavior: 'contain' // Prevent scroll chaining
            }}
          >
            {selectedCourse && currentChatKey && chatMessages[currentChatKey] && Array.isArray(chatMessages[currentChatKey]) && chatMessages[currentChatKey].length > 0 && (() => {
              // Additional check: verify the selected chat/course doesn't belong to a completed student/course
              if (userType === 'teacher') {
                const [courseId, studentId] = currentChatKey.split('_')
                try {
                  const enrolledStudents = getCourseStudents(parseInt(courseId))
                  const student = enrolledStudents.find(s => String(s.studentId) === String(studentId))
                  // Only hide if student is found AND is completed
                  // If student not found, still show messages (might be valid)
                  if (student && (student.isCompleted || (student.progress && parseFloat(student.progress) >= 100))) {
                    return false
                  }
                } catch (error) {
                  console.error('Error checking student completion:', error)
                  // On error, still show messages
                }
              } else if (userType === 'student') {
                // Check if the selected course is completed
                try {
                  const enrolledCourses = getEnrolledCourses()
                  const enrollment = enrolledCourses.find(e => String(e.courseId) === String(currentChatKey))
                  if (enrollment) {
                    const progressValue = typeof enrollment.progress === 'number' 
                      ? enrollment.progress 
                      : parseFloat(enrollment.progress || '0')
                    if (!isNaN(progressValue) && progressValue >= 100) {
                      return false
                    }
                  }
                } catch (error) {
                  console.error('Error checking course completion:', error)
                }
              }
              return true
            })() ? (
              <>
                {chatMessages[currentChatKey].map(msg => {
                  if (!msg || !msg.id) return null
                  const isFromOther = userType === 'student' 
                    ? (msg.direction === 'teacher_to_student' || !msg.direction)
                    : (msg.direction === 'student_to_teacher')
                  const isZoomLink = msg.messageType === 'zoom_link'

                  return (
                    <div
                      key={msg.id}
                      style={{
                        display: 'flex',
                        justifyContent: isFromOther ? 'flex-start' : 'flex-end',
                        marginBottom: '0.5rem'
                      }}
                    >
                      <div
                        style={{
                          maxWidth: '75%',
                          padding: '0.75rem 1rem',
                          borderRadius: '12px',
                          backgroundColor: isFromOther
                            ? (isZoomLink ? '#fff3cd' : '#ffffff')
                            : '#c85716',
                          color: isFromOther ? '#110a06' : '#ffffff',
                          border: isFromOther ? '1px solid #e9ecef' : 'none',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
                        }}
                      >
                        <div style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                          {isFromOther ? renderMessageWithLinks(msg.message || '') : (msg.message || '')}
                        </div>
                        <div
                          style={{
                            fontSize: '0.7rem',
                            color: isFromOther ? '#6c757d' : 'rgba(255,255,255,0.7)',
                            marginTop: '0.25rem',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                        >
                          <span>
                            {msg.sentAt ? new Date(msg.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                          {/* "New" tag removed - messages are auto-marked as read when chat opens */}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#6c757d' }}>
                <i className="bi bi-chat" style={{ fontSize: '2rem', marginBottom: '0.5rem', display: 'block', color: '#dee2e6' }}></i>
                <p style={{ fontSize: '0.9rem' }}>
                  {selectedCourse ? 'No messages yet. Start the conversation!' : (userType === 'student' ? 'Select a course to view messages' : 'Select a student to view messages')}
                </p>
              </div>
            )}
          </div>

          {/* Input Area */}
          <div style={{ padding: '1rem', borderTop: '1px solid #e9ecef', backgroundColor: '#ffffff' }}>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <textarea
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSendMessage()
                  }
                }}
                rows="2"
                placeholder={isMessagingAllowed ? 'Type your message... (min 5 chars)' : (userType === 'student' ? 'Select an active course to send messages' : 'Select a student to send messages')}
                disabled={!isMessagingAllowed}
                style={{
                  flex: 1,
                  padding: '10px',
                  border: '1px solid #dee2e6',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  resize: 'none',
                  fontFamily: 'inherit',
                  backgroundColor: isMessagingAllowed ? '#ffffff' : '#f1f3f5',
                  cursor: isMessagingAllowed ? 'text' : 'not-allowed',
                  color: isMessagingAllowed ? '#110a06' : '#6c757d'
                }}
              />
              <button
                onClick={handleSendMessage}
                style={{
                  width: '48px',
                  height: '48px',
                  backgroundColor: newMessage.trim().length >= 5 && isMessagingAllowed ? '#c85716' : '#f1f3f5',
                  color: newMessage.trim().length >= 5 && isMessagingAllowed ? '#ffffff' : '#adb5bd',
                  border: 'none',
                  borderRadius: '50%',
                  cursor: isMessagingAllowed ? 'pointer' : 'not-allowed',
                  transition: 'transform 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: isMessagingAllowed ? 1 : 0.6
                }}
                disabled={!isMessagingAllowed}
              >
                <i className="bi bi-send" style={{ fontSize: '1.1rem' }}></i>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default ChatWidget

