import React, { useMemo, useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { coursesData } from './coursesData'
import { getEnrolledCourses } from '../../utils/courseEnrollment'
import { getStudentMessages, markMessageAsRead, dismissMessage, getStudentOutgoingMessages } from '../../utils/studentTeacherManagement'
import { getCurrentUser, isAuthenticated, isStudent } from '../../utils/auth'
import { getAllCourses, getCourseInstructor, getInstructorAssignments } from '../../utils/courseManagement'
import { getTeacherProfile } from '../../utils/teacherProfile'
import ChatWidget from '../../components/ChatWidget'

function StudentDashboard() {
  const navigate = useNavigate()

  const [enrolledCourses, setEnrolledCourses] = useState(() => {
    try {
      return getEnrolledCourses()
    } catch (error) {
      console.error('Error loading enrolled courses:', error)
      return []
    }
  })

  // Refresh enrolled courses on mount
  useEffect(() => {
    try {
      setEnrolledCourses(getEnrolledCourses())
    } catch (error) {
      console.error('Error refreshing enrolled courses:', error)
    }
  }, [])

  // Listen for custom event from checkout page and refresh when needed
  useEffect(() => {
    const handleEnrollmentUpdate = () => {
      setEnrolledCourses(getEnrolledCourses())
    }

    // Handle enrollment verification (automatic verification or admin confirmation)
    const handleEnrollmentVerified = (event) => {
      const { courseId, studentId } = event.detail || {}
      const currentUser = getCurrentUser()
      
      console.log('Enrollment verified event received:', { courseId, studentId, currentUserId: currentUser?.id })
      
      // Always refresh if it's for the current student, or if studentId is not provided (refresh all)
      if (!studentId || String(studentId) === String(currentUser?.id)) {
        console.log(`Course ${courseId} verified! Refreshing enrollments immediately...`)
        // Force immediate refresh - use setTimeout to ensure state update happens
        setTimeout(() => {
          const refreshed = getEnrolledCourses()
          console.log('Refreshed enrollments:', refreshed.map(e => ({ 
            courseId: e.courseId, 
            status: e.status,
            studentId: e.studentId
          })))
          setEnrolledCourses([...refreshed]) // Create new array to force re-render
        }, 100)
      }
    }

    // Handle storage events (for cross-tab updates)
    const handleStorageChange = (event) => {
      // Check if the storage key is for enrollments
      if (event.key === 'student_enrollments' || event.key === null) {
        console.log('Storage changed, refreshing enrollments...')
        const refreshed = getEnrolledCourses()
        console.log('Refreshed enrollments from storage:', refreshed.map(e => ({ 
          courseId: e.courseId, 
          status: e.status 
        })))
        setEnrolledCourses(refreshed)
      }
    }

    // Listen for custom events
    window.addEventListener('courseEnrolled', handleEnrollmentUpdate)
    window.addEventListener('enrollmentVerified', handleEnrollmentVerified)
    
    // Listen for storage events (works across tabs/windows)
    window.addEventListener('storage', handleStorageChange)
    
    // Also refresh when window gains focus (user returns to tab)
    const handleFocus = () => {
      setEnrolledCourses(getEnrolledCourses())
    }
    window.addEventListener('focus', handleFocus)

    // Refresh when component becomes visible (handles navigation from checkout)
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        setEnrolledCourses(getEnrolledCourses())
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    
    // Poll for enrollment updates (check every 1 second if on dashboard)
    // This ensures the dashboard updates when admin confirms payment
    const pollInterval = setInterval(() => {
      const refreshed = getEnrolledCourses()
      setEnrolledCourses(refreshed)
    }, 1000)

    return () => {
      window.removeEventListener('courseEnrolled', handleEnrollmentUpdate)
      window.removeEventListener('enrollmentVerified', handleEnrollmentVerified)
      window.removeEventListener('storage', handleStorageChange)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      clearInterval(pollInterval)
    }
  }, [])
  
  // Get course details for enrolled courses (active and pending)
  const enrolledCoursesWithDetails = useMemo(() => {
    const teacherCourses = getAllCourses()
    const allCourses = [...coursesData, ...teacherCourses]
    
    return enrolledCourses.map(enrolled => {
      // Handle both string and number courseId types
      const course = allCourses.find(c => 
        String(c.id) === String(enrolled.courseId) || 
        Number(c.id) === Number(enrolled.courseId)
      )
      if (!course) return null
      
      // Get instructor name
      const instructor = getCourseInstructor(enrolled.courseId) || course.teacher
      
      // Preserve enrollment status (pending/active/completed) separately from course status (pending/approved/rejected)
      const enrollmentStatus = enrolled.status // This is the enrollment status: 'pending', 'active', 'completed'
      const courseApprovalStatus = course.status // This is the course approval status: 'pending', 'approved', 'rejected'
      
      return {
        ...course, // Course details first
        ...enrolled, // Enrollment data second (overwrites course properties where needed)
        status: enrollmentStatus, // IMPORTANT: Preserve enrollment status, not course status
        courseApprovalStatus: courseApprovalStatus, // Store course approval status separately
        teacher: instructor
      }
    }).filter(course => course !== null) // Remove any null entries
  }, [enrolledCourses])

  // Separate active, completed, and pending enrollments
  const activeEnrollments = useMemo(() => {
    try {
      return (enrolledCoursesWithDetails || []).filter(course => 
        course && 
        (course.status === 'active' || !course.status) && 
        (course.progress || 0) < 100 // Not completed yet
      )
    } catch (error) {
      console.error('Error filtering active enrollments:', error)
      return []
    }
  }, [enrolledCoursesWithDetails])

  const completedEnrollments = useMemo(() => {
    try {
      return (enrolledCoursesWithDetails || []).filter(course => 
        course && 
        (course.status === 'active' || !course.status || course.status === 'completed') && 
        (course.progress || 0) >= 100 // Completed courses
      )
    } catch (error) {
      console.error('Error filtering completed enrollments:', error)
      return []
    }
  }, [enrolledCoursesWithDetails])

  const pendingEnrollments = useMemo(() => {
    try {
      return (enrolledCoursesWithDetails || []).filter(course => course && course.status === 'pending')
    } catch (error) {
      console.error('Error filtering pending enrollments:', error)
      return []
    }
  }, [enrolledCoursesWithDetails])

  // Calculate statistics (only for active enrollments)
  const totalCourses = (activeEnrollments || []).length
  const totalProgress = (activeEnrollments || []).reduce((sum, course) => sum + (course?.progress || 0), 0)
  const averageProgress = totalCourses > 0 ? Math.round(totalProgress / totalCourses) : 0
  // Count completed courses from all enrollments (not just active)
  const completedCourses = useMemo(() => {
    try {
      return (enrolledCoursesWithDetails || []).filter(course => 
        course && (course.progress || 0) >= 100
      ).length
    } catch (error) {
      console.error('Error counting completed courses:', error)
      return 0
    }
  }, [enrolledCoursesWithDetails])

  // Get student messages and Zoom links
  const [messages, setMessages] = useState([])
  const [outgoingMessages, setOutgoingMessages] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [upcomingClassPage, setUpcomingClassPage] = useState(0)
  

  // Filter out expired messages (where date/time has passed)
  const filterExpiredMessages = (msgs) => {
    const now = new Date()
    return msgs.filter(msg => {
      if (msg.messageType === 'zoom_link' && msg.date && msg.time) {
        try {
          // Parse date and time
          const [year, month, day] = msg.date.split('-').map(Number)
          const [hours, minutes] = msg.time.split(':').map(Number)
          const msgDateTime = new Date(year, month - 1, day, hours, minutes)
          
          // Add 1 hour to the meeting start time for expiration
          const expirationTime = new Date(msgDateTime.getTime() + 60 * 60 * 1000)
          
          // If expiration time has passed, exclude it
          if (expirationTime < now) {
            return false
          }
        } catch (e) {
          // If parsing fails, keep the message
          return true
        }
      }
      return true
    })
  }

  const loadMessages = () => {
    try {
      const currentUser = getCurrentUser()
      if (currentUser) {
        const studentId = currentUser.id || '1'
        let studentMessages = getStudentMessages(studentId)
        
        // Filter out expired messages (but keep zoom links for upcoming classes)
        studentMessages = filterExpiredMessages(studentMessages)
        
        // Load outgoing messages
        const outgoing = getStudentOutgoingMessages(studentId)
        
        setMessages(studentMessages)
        setOutgoingMessages(outgoing)
        setUnreadCount(studentMessages.filter(m => !m.read).length)
      }
    } catch (error) {
      console.error('Error loading messages:', error)
      setMessages([])
      setOutgoingMessages([])
      setUnreadCount(0)
    }
  }


  // Generate upcoming classes from enrolled courses with schedules and Zoom link messages
  const upcomingClasses = useMemo(() => {
    try {
      const classes = []
      const currentUser = getCurrentUser()
      const studentId = currentUser?.id || '1'
      const now = new Date()
      
      // Get all student messages
      let studentMessages = getStudentMessages(studentId)
      
      // Filter out expired messages
      studentMessages = filterExpiredMessages(studentMessages)
      
      // Add classes from course schedules
      activeEnrollments.forEach((course, index) => {
        if (course.schedule) {
          classes.push({
            id: `class-${course.id}-${index}`,
            courseId: course.id,
            courseTitle: course.title,
            sessionTitle: `${course.title} - Live Session`,
            schedule: course.schedule,
            teacher: course.teacher || 'Instructor',
            type: 'live',
            source: 'schedule'
          })
        }
      })
      
      // Add classes from Zoom link messages (with date/time)
      studentMessages.forEach((msg) => {
        if (msg.messageType === 'zoom_link') {
          const course = activeEnrollments.find(c => c.id === msg.courseId)
          if (course) {
            // Check if message date/time has passed (show until 1 hour after start time)
            let isExpired = false
            if (msg.date && msg.time) {
              try {
                const [year, month, day] = msg.date.split('-').map(Number)
                const [hours, minutes] = msg.time.split(':').map(Number)
                const msgDateTime = new Date(year, month - 1, day, hours, minutes)
                // Add 1 hour to the meeting start time
                const expirationTime = new Date(msgDateTime.getTime() + 60 * 60 * 1000)
                isExpired = expirationTime < now
              } catch (e) {
                // If parsing fails, don't exclude
              }
            }
            
            if (isExpired) {
              return // Skip expired classes
            }
            
            // Format date and time
            let dateTimeStr = ''
            if (msg.date) {
              try {
                // Handle date string (could be YYYY-MM-DD format or ISO string)
                const date = new Date(msg.date)
                if (!isNaN(date.getTime())) {
                  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
                  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
                  dateTimeStr = `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`
                } else {
                  // If date parsing fails, use the raw string
                  dateTimeStr = msg.date
                }
              } catch (e) {
                dateTimeStr = msg.date
              }
            }
            if (msg.time) {
              try {
                const [hours, minutes] = msg.time.split(':')
                const hour = parseInt(hours)
                if (!isNaN(hour)) {
                  const ampm = hour >= 12 ? 'pm' : 'am'
                  const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour
                  const timeStr = `${displayHour}:${minutes} ${ampm}`
                  dateTimeStr = dateTimeStr ? `${dateTimeStr} at ${timeStr}` : timeStr
                } else {
                  dateTimeStr = dateTimeStr ? `${dateTimeStr} at ${msg.time}` : msg.time
                }
              } catch (e) {
                dateTimeStr = dateTimeStr ? `${dateTimeStr} at ${msg.time}` : msg.time
              }
            }
          
            // Extract Zoom link from message (with or without protocol)
            // Try multiple patterns to catch different URL formats
            let zoomLink = null
            const patterns = [
              /(https?:\/\/[^\s\n]+)/,  // URLs with protocol
              /(zoom\.us\/[^\s\n]+)/i,   // Zoom-specific URLs
              /([a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9]*\.[a-zA-Z]{2,}[^\s\n]*)/  // Domain-like patterns
            ]
            
            for (const pattern of patterns) {
              const match = msg.message.match(pattern)
              if (match && match[0]) {
                zoomLink = match[0].trim()
                break
              }
            }
            
            // Only add to upcoming classes if we have a zoom link
            if (zoomLink) {
              classes.push({
                id: `zoom-${msg.id}`,
                courseId: msg.courseId,
                courseTitle: course.title,
                sessionTitle: `${course.title} - Zoom Meeting`,
                schedule: dateTimeStr || 'Scheduled',
                teacher: msg.teacherName || course.teacher || 'Instructor',
                type: 'live',
                source: 'zoom_link',
                messageId: msg.id,
                zoomLink: zoomLink,
                dateTime: msg.date && msg.time ? new Date(`${msg.date}T${msg.time}`) : null
              })
            }
          }
        }
      })
      
      // Sort by date if available, otherwise keep original order
      return classes.sort((a, b) => {
        // Prioritize Zoom link messages with dates
        if (a.source === 'zoom_link' && b.source === 'schedule') return -1
        if (a.source === 'schedule' && b.source === 'zoom_link') return 1
        // Sort by date if available
        if (a.dateTime && b.dateTime) {
          return a.dateTime - b.dateTime
        }
        if (a.dateTime) return -1
        if (b.dateTime) return 1
        return 0
      })
    } catch (error) {
      console.error('Error generating upcoming classes:', error)
      return []
    }
  }, [activeEnrollments, messages])
  
  // Paginated upcoming classes (3 per page)
  const classesPerPage = 3
  const paginatedClasses = upcomingClasses.slice(upcomingClassPage * classesPerPage, (upcomingClassPage + 1) * classesPerPage)
  const totalClassPages = Math.ceil(upcomingClasses.length / classesPerPage)

  useEffect(() => {
    loadMessages()
    
    // Refresh messages when window gains focus
    const handleFocus = () => {
      loadMessages()
    }
    window.addEventListener('focus', handleFocus)
    
    // Refresh messages periodically
    const interval = setInterval(loadMessages, 5000) // Every 5 seconds
    
    return () => {
      window.removeEventListener('focus', handleFocus)
      clearInterval(interval)
    }
  }, [enrolledCourses]) // Refresh when enrollments change
  
  // Reset upcoming class page when classes change
  useEffect(() => {
    setUpcomingClassPage(0)
  }, [upcomingClasses.length])


  // Get all assigned teachers from enrolled courses
  const assignedTeachers = useMemo(() => {
    if (activeEnrollments.length === 0) return []
    
    const teachersMap = new Map()
    const assignments = getInstructorAssignments()
    const teacherCourses = getAllCourses()
    
    activeEnrollments.forEach(course => {
      let teacherId = null
      let teacherName = course.teacher || 'Instructor'
      let teacherProfile = null
      
      // Check instructor assignments
      const assignment = assignments[course.id]
      if (assignment && assignment.teacherId) {
        teacherId = assignment.teacherId
        teacherProfile = getTeacherProfile(teacherId)
      } else {
        // Check if it's a teacher-created course
        const teacherCourse = teacherCourses.find(c => c.id === course.id)
        if (teacherCourse && teacherCourse.createdBy) {
          teacherId = teacherCourse.createdBy
          teacherProfile = getTeacherProfile(teacherId)
        }
      }
      
      // Use teacherId as key, or fallback to teacher name
      const key = teacherId || teacherName
      
      if (!teachersMap.has(key)) {
        teachersMap.set(key, {
          teacherId: teacherId,
          name: teacherName,
          title: teacherProfile?.title || 'Course Instructor',
          bio: teacherProfile?.bio || `Teaching course${activeEnrollments.length > 1 ? 's' : ''}`,
          courses: [course.title],
          image: teacherProfile?.profileImage || `https://ui-avatars.com/api/?name=${encodeURIComponent(teacherName)}&size=200&background=c85716&color=fff`
        })
      } else {
        // Add course to existing teacher
        const existing = teachersMap.get(key)
        existing.courses.push(course.title)
      }
    })
    
    return Array.from(teachersMap.values())
  }, [activeEnrollments])

  // State for current instructor index
  const [currentInstructorIndex, setCurrentInstructorIndex] = useState(0)
  
  // Reset to first instructor when teachers list changes
  useEffect(() => {
    if (assignedTeachers.length > 0 && currentInstructorIndex >= assignedTeachers.length) {
      setCurrentInstructorIndex(0)
    }
  }, [assignedTeachers.length, currentInstructorIndex])
  
  const currentInstructor = assignedTeachers[currentInstructorIndex] || null


  const handleMarkAsRead = (messageId) => {
    markMessageAsRead(messageId)
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, read: true } : m))
    setUnreadCount(prev => Math.max(0, prev - 1))
  }

  const handleDismissMessage = (messageId, e) => {
    e.stopPropagation() // Prevent triggering mark as read
    dismissMessage(messageId)
    setMessages(prev => {
      const filtered = prev.filter(m => m.id !== messageId)
      return filtered
    })
    setUnreadCount(prev => {
      const dismissedMsg = messages.find(m => m.id === messageId)
      return dismissedMsg && !dismissedMsg.read ? Math.max(0, prev - 1) : prev
    })
  }

  // Check if a message type is dismissible (simple messages)
  const isDismissible = (messageType) => {
    // Allow dismissing info, announcement, and reminder messages
    // But not zoom_link messages as they are important
    return messageType === 'info' || messageType === 'announcement' || messageType === 'reminder'
  }

  // Get course name from courseId
  const getCourseName = (courseId) => {
    if (!courseId) return 'General'
    try {
      const teacherCourses = getAllCourses()
      const allCourses = [...coursesData, ...(teacherCourses || [])]
      const course = allCourses.find(c => c && c.id === parseInt(courseId))
      return course && course.title ? course.title : 'Unknown Course'
    } catch (error) {
      console.error('Error getting course name:', error)
      return 'Unknown Course'
    }
  }


  // Normalize URL - add https:// if protocol is missing
  const normalizeUrl = (url) => {
    if (!url) return ''
    // Remove any whitespace
    url = url.trim()
    // If it already has http:// or https://, return as is
    if (url.match(/^https?:\/\//i)) {
      return url
    }
    // If it looks like a domain (contains a dot and no spaces), add https://
    if (url.match(/^[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9]*\.[a-zA-Z]{2,}/)) {
      return `https://${url}`
    }
    // Otherwise return as is (might be a relative path or invalid)
    return url
  }

  // Convert URLs in text to clickable links
  const renderMessageWithLinks = (text) => {
    if (!text || typeof text !== 'string') return ''
    
    try {
      // Regular expression to match URLs (with or without protocol)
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
              onMouseEnter={(e) => {
                e.currentTarget.style.color = '#0056b3'
                e.currentTarget.style.textDecoration = 'underline'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = '#0d6efd'
                e.currentTarget.style.textDecoration = 'underline'
              }}
            >
              {part}
            </a>
          )
        }
        return <span key={index}>{part || ''}</span>
      })
    } catch (error) {
      console.error('Error rendering message with links:', error)
      return text || ''
    }
  }

  // Format date
  const formatDate = (dateString) => {
    if (!dateString) return ''
    const date = new Date(dateString)
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`
  }

  // Format time
  const formatTime = (timeString) => {
    if (!timeString) return ''
    const [hours, minutes] = timeString.split(':')
    const hour = parseInt(hours)
    const ampm = hour >= 12 ? 'pm' : 'am'
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour
    return `${displayHour}:${minutes} ${ampm}`
  }

  const getSessionIcon = (type) => {
    switch(type) {
      case 'live':
        return 'bi-camera-video'
      case 'qa':
        return 'bi-question-circle'
      case 'workshop':
        return 'bi-lightbulb'
      default:
        return 'bi-calendar-event'
    }
  }

  const getSessionColor = (type) => {
    switch(type) {
      case 'live':
        return '#dc3545'
      case 'qa':
        return '#0d6efd'
      case 'workshop':
        return '#198754'
      default:
        return '#6c757d'
    }
  }

  // Authentication check
  useEffect(() => {
    if (!isAuthenticated() || !isStudent()) {
      navigate('/training/auth')
    }
  }, [navigate])

  return (
    <div style={{ backgroundColor: '#f8f9fa', minHeight: '100vh', paddingTop: '150px', paddingBottom: '3rem' }}>
      <div className="container" style={{ maxWidth: '1400px' }}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: '700', color: '#110a06', marginBottom: '0.5rem' }}>
            My Dashboard
          </h1>
          <p style={{ fontSize: '1.1rem', color: '#6c757d', marginBottom: '1.5rem' }}>
            View your upcoming live Zoom sessions and manage your enrolled courses.
          </p>
        </div>


        {/* Statistics Cards */}
        <div className="row g-4 mb-4">
          <div className="col-lg-3 col-md-6">
            <div style={{
              backgroundColor: '#ffffff',
              padding: '1.5rem',
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '2.5rem', fontWeight: '700', color: '#c85716', marginBottom: '0.5rem' }}>
                {totalCourses}
              </div>
              <div style={{ fontSize: '0.9rem', color: '#6c757d' }}>Enrolled Courses</div>
            </div>
          </div>
          <div className="col-lg-3 col-md-6">
            <div style={{
              backgroundColor: '#ffffff',
              padding: '1.5rem',
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '2.5rem', fontWeight: '700', color: '#198754', marginBottom: '0.5rem' }}>
                {averageProgress}%
              </div>
              <div style={{ fontSize: '0.9rem', color: '#6c757d' }}>Average Progress</div>
            </div>
          </div>
          <div className="col-lg-3 col-md-6">
            <div style={{
              backgroundColor: '#ffffff',
              padding: '1.5rem',
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '2.5rem', fontWeight: '700', color: '#0d6efd', marginBottom: '0.5rem' }}>
                {completedCourses}
              </div>
              <div style={{ fontSize: '0.9rem', color: '#6c757d' }}>Completed Courses</div>
            </div>
          </div>
          <div className="col-lg-3 col-md-6">
            <div style={{
              backgroundColor: '#ffffff',
              padding: '1.5rem',
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '2.5rem', fontWeight: '700', color: '#ffc107', marginBottom: '0.5rem' }}>
                {upcomingClasses.length}
              </div>
              <div style={{ fontSize: '0.9rem', color: '#6c757d' }}>Upcoming Classes</div>
            </div>
          </div>
        </div>

        <div className="row g-4">
          {/* Main Content - Enrolled Courses */}
          <div className="col-lg-8">
            <div style={{
              backgroundColor: '#ffffff',
              padding: '2rem',
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              marginBottom: '2rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h3 style={{ fontSize: '1.5rem', fontWeight: '600', color: '#110a06', margin: 0 }}>
                  My Courses
                </h3>
                <Link
                  to="/training/catalog"
                  style={{
                    color: '#c85716',
                    textDecoration: 'none',
                    fontSize: '0.9rem',
                    fontWeight: '500',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                  }}
                >
                  Browse More Courses
                  <i className="bi bi-arrow-right"></i>
                </Link>
              </div>

              {/* Pending Enrollments */}
              {pendingEnrollments.length > 0 && (
                <div style={{ marginBottom: '2rem' }}>
                  <h4 style={{
                    fontSize: '1.2rem',
                    fontWeight: '600',
                    color: '#110a06',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                  }}>
                    <i className="bi bi-clock-history" style={{ color: '#ffc107' }}></i>
                    Pending Enrollments ({pendingEnrollments.length})
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
                    {pendingEnrollments.map((course) => (
                      <div
                        key={course.id}
                        style={{
                          border: '1px solid #ffc107',
                          borderRadius: '8px',
                          padding: '1.5rem',
                          backgroundColor: '#fff3cd'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                          <h5 style={{
                            fontSize: '1.1rem',
                            fontWeight: '600',
                            color: '#110a06',
                            margin: 0
                          }}>
                            {course.title}
                          </h5>
                          <span style={{
                            padding: '4px 10px',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: '600',
                            backgroundColor: '#ffc107',
                            color: '#856404'
                          }}>
                            Pending Verification
                          </span>
                        </div>
                        <p style={{
                          fontSize: '0.9rem',
                          color: '#856404',
                          marginBottom: '0.5rem'
                        }}>
                          Payment Method: {course.paymentMethod}
                        </p>
                        {course.transactionId && (
                          <p style={{
                            fontSize: '0.85rem',
                            color: '#856404',
                            marginBottom: '0.5rem'
                          }}>
                            Transaction ID: <strong>{course.transactionId}</strong>
                          </p>
                        )}
                        <p style={{
                          fontSize: '0.85rem',
                          color: '#856404',
                          margin: 0
                        }}>
                          <i className="bi bi-info-circle" style={{ marginRight: '0.25rem' }}></i>
                          Your enrollment is pending verification. Your course will be activated once payment is confirmed.
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Enrollments Section */}
              {activeEnrollments.length > 0 && (
                <div style={{ marginBottom: '1rem' }}>
                  <h4 style={{
                    fontSize: '1.2rem',
                    fontWeight: '600',
                    color: '#110a06',
                    marginBottom: '1rem'
                  }}>
                    Active Courses ({activeEnrollments.length})
                  </h4>
                </div>
              )}

              {activeEnrollments.length === 0 && pendingEnrollments.length === 0 && completedEnrollments.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '3rem',
                  color: '#6c757d'
                }}>
                  <i className="bi bi-book" style={{ fontSize: '3rem', marginBottom: '1rem', display: 'block', color: '#dee2e6' }}></i>
                  <p style={{ fontSize: '1.1rem', marginBottom: '1rem' }}>No enrolled courses yet</p>
                  <Link
                    to="/training/catalog"
                    style={{
                      display: 'inline-block',
                      padding: '10px 20px',
                      backgroundColor: '#c85716',
                      color: '#ffffff',
                      borderRadius: '6px',
                      textDecoration: 'none',
                      fontWeight: '500'
                    }}
                  >
                    Explore Courses
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  {activeEnrollments.map((course) => (
                    <Link
                      key={course.id}
                      to={`/training/course/${course.id}`}
                      style={{ textDecoration: 'none', color: 'inherit' }}
                    >
                      <div style={{
                        border: '1px solid #e9ecef',
                        borderRadius: '8px',
                        overflow: 'hidden',
                        transition: 'transform 0.2s, box-shadow 0.2s',
                        display: 'flex',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-2px)'
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)'
                        e.currentTarget.style.boxShadow = 'none'
                      }}
                      >
                        {/* Course Image */}
                        <div style={{
                          width: '200px',
                          height: '150px',
                          flexShrink: 0,
                          overflow: 'hidden'
                        }}>
                          <img
                            src={course.image}
                            alt={course.title}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover'
                            }}
                          />
                        </div>

                        {/* Course Info */}
                        <div style={{
                          flex: 1,
                          padding: '1.5rem',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between'
                        }}>
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                              <h4 style={{
                                fontSize: '1.2rem',
                                fontWeight: '600',
                                color: '#110a06',
                                margin: 0,
                                marginBottom: '0.5rem'
                              }}>
                                {course.title}
                              </h4>
                              {course.badge && (
                                <span style={{
                                  padding: '4px 10px',
                                  borderRadius: '4px',
                                  fontSize: '0.75rem',
                                  fontWeight: '600',
                                  backgroundColor: course.badge === 'Bestseller' ? '#0dcaf0' : '#fd7e14',
                                  color: '#ffffff',
                                  marginLeft: '1rem'
                                }}>
                                  {course.badge}
                                </span>
                              )}
                            </div>
                            <p style={{
                              fontSize: '0.9rem',
                              color: '#6c757d',
                              marginBottom: '0.75rem'
                            }}>
                              {course.teacher} • {course.level}
                            </p>
                            <p style={{
                              fontSize: '0.85rem',
                              color: '#6c757d',
                              marginBottom: '1rem',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden'
                            }}>
                              {course.description}
                            </p>
                          </div>

                          {/* Session Info */}
                          <div>
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              marginBottom: '0.75rem'
                            }}>
                              <i className="bi bi-camera-video" style={{ color: '#c85716', fontSize: '1rem' }}></i>
                              <span style={{ fontSize: '0.9rem', fontWeight: '500', color: '#110a06' }}>
                                Live Zoom Sessions
                              </span>
                            </div>
                            
                            <p style={{ fontSize: '0.85rem', color: '#6c757d', marginBottom: '0.75rem', lineHeight: '1.5' }}>
                              Check your messages and upcoming classes for Zoom meeting links. Sessions are delivered live at the scheduled time.
                            </p>
                            
                            <div style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              fontSize: '0.85rem',
                              color: '#6c757d'
                            }}>
                              <span>
                                <i className="bi bi-calendar-check" style={{ marginRight: '0.25rem' }}></i>
                                Enrolled: {formatDate(course.enrolledDate)}
                              </span>
                              <span>
                                <i className="bi bi-broadcast-pin" style={{ marginRight: '0.25rem' }}></i>
                                Live attendance required
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}

                  {/* Completed Courses Section */}
                  {completedEnrollments.length > 0 && (
                    <>
                      <div style={{ marginTop: '2rem', marginBottom: '1rem' }}>
                        <h4 style={{
                          fontSize: '1.2rem',
                          fontWeight: '600',
                          color: '#110a06',
                          marginBottom: '1rem'
                        }}>
                          Completed Courses ({completedEnrollments.length})
                        </h4>
                      </div>
                      {completedEnrollments.map((course) => (
                        <Link
                          key={course.id}
                          to={`/training/course/${course.id}`}
                          style={{ textDecoration: 'none', color: 'inherit' }}
                        >
                          <div style={{
                            border: '2px solid #198754',
                            borderRadius: '8px',
                            overflow: 'hidden',
                            transition: 'transform 0.2s, box-shadow 0.2s',
                            display: 'flex',
                            cursor: 'pointer',
                            backgroundColor: '#f8fff9',
                            position: 'relative'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.transform = 'translateY(-2px)'
                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(25, 135, 84, 0.2)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = 'translateY(0)'
                            e.currentTarget.style.boxShadow = 'none'
                          }}
                          >
                            {/* Completed Badge */}
                            <div style={{
                              position: 'absolute',
                              top: '10px',
                              right: '10px',
                              zIndex: 10,
                              padding: '6px 12px',
                              backgroundColor: '#198754',
                              color: '#ffffff',
                              borderRadius: '20px',
                              fontSize: '0.75rem',
                              fontWeight: '600',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}>
                              <i className="bi bi-check-circle-fill"></i>
                              Completed
                            </div>

                            {/* Course Image */}
                            <div style={{
                              width: '200px',
                              height: '150px',
                              flexShrink: 0,
                              overflow: 'hidden',
                              opacity: 0.9
                            }}>
                              <img
                                src={course.image}
                                alt={course.title}
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'cover'
                                }}
                              />
                            </div>

                            {/* Course Info */}
                            <div style={{
                              flex: 1,
                              padding: '1.5rem',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between'
                            }}>
                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                                  <h4 style={{
                                    fontSize: '1.2rem',
                                    fontWeight: '600',
                                    color: '#110a06',
                                    margin: 0,
                                    marginBottom: '0.5rem'
                                  }}>
                                    {course.title}
                                  </h4>
                                </div>
                                <p style={{
                                  fontSize: '0.9rem',
                                  color: '#6c757d',
                                  marginBottom: '0.75rem'
                                }}>
                                  {course.teacher} • {course.level}
                                </p>
                                <p style={{
                                  fontSize: '0.85rem',
                                  color: '#6c757d',
                                  marginBottom: '1rem',
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden'
                                }}>
                                  {course.description}
                                </p>
                              </div>

                              <div style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                fontSize: '0.85rem',
                                color: '#198754',
                                fontWeight: '600'
                              }}>
                                <span>
                                  <i className="bi bi-check-circle-fill" style={{ marginRight: '0.25rem' }}></i>
                                  Progress: 100%
                                </span>
                                <span>
                                  <i className="bi bi-calendar-check" style={{ marginRight: '0.25rem' }}></i>
                                  Completed
                                </span>
                              </div>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="col-lg-4">
            {/* Assigned Teachers Card */}
            {currentInstructor && (
              <div style={{
                backgroundColor: '#ffffff',
                padding: '1.5rem',
                borderRadius: '8px',
                border: '1px solid #e9ecef',
                marginBottom: '2rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h5 style={{
                    fontSize: '1.1rem',
                    fontWeight: '600',
                    color: '#110a06',
                    margin: 0
                  }}>
                    Your Instructors
                  </h5>
                  {assignedTeachers.length > 1 && (
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button
                        onClick={() => setCurrentInstructorIndex(prev => Math.max(0, prev - 1))}
                        disabled={currentInstructorIndex === 0}
                        style={{
                          padding: '6px 10px',
                          backgroundColor: currentInstructorIndex === 0 ? '#e9ecef' : '#c85716',
                          color: currentInstructorIndex === 0 ? '#6c757d' : '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: currentInstructorIndex === 0 ? 'not-allowed' : 'pointer',
                          fontSize: '0.9rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '32px',
                          height: '32px'
                        }}
                        title="Previous instructor"
                      >
                        <i className="bi bi-chevron-left"></i>
                      </button>
                      <span style={{ fontSize: '0.8rem', color: '#6c757d', minWidth: '40px', textAlign: 'center' }}>
                        {currentInstructorIndex + 1}/{assignedTeachers.length}
                      </span>
                      <button
                        onClick={() => setCurrentInstructorIndex(prev => Math.min(assignedTeachers.length - 1, prev + 1))}
                        disabled={currentInstructorIndex >= assignedTeachers.length - 1}
                        style={{
                          padding: '6px 10px',
                          backgroundColor: currentInstructorIndex >= assignedTeachers.length - 1 ? '#e9ecef' : '#c85716',
                          color: currentInstructorIndex >= assignedTeachers.length - 1 ? '#6c757d' : '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: currentInstructorIndex >= assignedTeachers.length - 1 ? 'not-allowed' : 'pointer',
                          fontSize: '0.9rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '32px',
                          height: '32px'
                        }}
                        title="Next instructor"
                      >
                        <i className="bi bi-chevron-right"></i>
                      </button>
                    </div>
                  )}
                </div>
                <div style={{
                  display: 'flex',
                  gap: '1rem',
                  marginBottom: '1rem'
                }}>
                  <div style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    overflow: 'hidden',
                    flexShrink: 0
                  }}>
                    <img
                      src={currentInstructor.image}
                      alt={currentInstructor.name}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                      }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <h6 style={{
                      fontSize: '1rem',
                      fontWeight: '600',
                      color: '#110a06',
                      margin: 0,
                      marginBottom: '0.25rem'
                    }}>
                      {currentInstructor.name}
                    </h6>
                    <p style={{
                      fontSize: '0.85rem',
                      color: '#6c757d',
                      margin: 0,
                      marginBottom: '0.5rem'
                    }}>
                      {currentInstructor.title}
                    </p>
                    {currentInstructor.courses && currentInstructor.courses.length > 0 && (
                      <p style={{
                        fontSize: '0.8rem',
                        color: '#6c757d',
                        margin: 0
                      }}>
                        Teaching {currentInstructor.courses.length} course{currentInstructor.courses.length > 1 ? 's' : ''}
                      </p>
                    )}
                  </div>
                </div>
                {currentInstructor.bio && (
                  <p style={{
                    fontSize: '0.85rem',
                    color: '#6c757d',
                    marginBottom: '1rem',
                    lineHeight: '1.5'
                  }}>
                    {currentInstructor.bio}
                  </p>
                )}
                {currentInstructor.teacherId && (
                  <Link
                    to={`/training/teacher/${currentInstructor.teacherId}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '8px 16px',
                      backgroundColor: '#c85716',
                      color: '#ffffff',
                      borderRadius: '6px',
                      textDecoration: 'none',
                      fontSize: '0.9rem',
                      fontWeight: '500',
                      transition: 'background-color 0.2s'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#a0450f'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#c85716'
                    }}
                  >
                    <i className="bi bi-person-circle"></i>
                    View Profile
                  </Link>
                )}
              </div>
            )}

            {/* Upcoming Classes */}
            <div style={{
              backgroundColor: '#ffffff',
              padding: '1.5rem',
              borderRadius: '8px',
              border: '1px solid #e9ecef'
            }}>
              <h5 style={{
                fontSize: '1.1rem',
                fontWeight: '600',
                color: '#110a06',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}>
                <i className="bi bi-calendar-event"></i>
                Upcoming Classes
              </h5>
              {upcomingClasses.length === 0 ? (
                <p style={{ color: '#6c757d', fontSize: '0.9rem', margin: 0 }}>
                  No upcoming classes scheduled
                </p>
              ) : (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {paginatedClasses.map((classItem) => (
                      <div
                        key={classItem.id}
                        style={{
                          padding: '1rem',
                          backgroundColor: '#f8f9fa',
                          borderRadius: '6px',
                          border: '1px solid #e9ecef'
                        }}
                      >
                        <div style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.75rem',
                          marginBottom: '0.5rem'
                        }}>
                          <div style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '6px',
                            backgroundColor: getSessionColor(classItem.type),
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}>
                            <i className={`bi ${getSessionIcon(classItem.type)}`} style={{ color: '#ffffff', fontSize: '1rem' }}></i>
                          </div>
                          <div style={{ flex: 1 }}>
                            <h6 style={{
                              fontSize: '0.95rem',
                              fontWeight: '600',
                              color: '#110a06',
                              margin: 0,
                              marginBottom: '0.25rem'
                            }}>
                              {classItem.courseTitle}
                            </h6>
                            <p style={{
                              fontSize: '0.85rem',
                              color: '#6c757d',
                              margin: 0,
                              marginBottom: '0.5rem'
                            }}>
                              <i className="bi bi-person" style={{ marginRight: '0.25rem' }}></i>
                              {classItem.teacher}
                            </p>
                            <div style={{
                              fontSize: '0.8rem',
                              color: '#6c757d',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              marginBottom: classItem.zoomLink ? '0.5rem' : '0'
                            }}>
                              <i className="bi bi-clock" style={{ marginRight: '0.25rem' }}></i>
                              <span>{classItem.schedule}</span>
                            </div>
                            {classItem.zoomLink && (
                              <a
                                href={normalizeUrl(classItem.zoomLink)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  fontSize: '0.8rem',
                                  color: '#c85716',
                                  textDecoration: 'underline',
                                  fontWeight: '500',
                                  marginTop: '0.25rem',
                                  cursor: 'pointer'
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.opacity = '0.8'
                                  e.currentTarget.style.textDecoration = 'underline'
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.opacity = '1'
                                  e.currentTarget.style.textDecoration = 'underline'
                                }}
                              >
                                <i className="bi bi-camera-video"></i>
                                Join Zoom Meeting
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {totalClassPages > 1 && (
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '1rem', marginTop: '1rem' }}>
                      <button
                        onClick={() => setUpcomingClassPage(prev => Math.max(0, prev - 1))}
                        disabled={upcomingClassPage === 0}
                        style={{
                          padding: '8px 16px',
                          backgroundColor: upcomingClassPage === 0 ? '#e9ecef' : '#c85716',
                          color: upcomingClassPage === 0 ? '#6c757d' : '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: upcomingClassPage === 0 ? 'not-allowed' : 'pointer',
                          fontSize: '0.9rem',
                          fontWeight: '500',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem'
                        }}
                      >
                        <i className="bi bi-chevron-left"></i>
                        Previous
                      </button>
                      <span style={{ fontSize: '0.9rem', color: '#6c757d' }}>
                        Page {upcomingClassPage + 1} of {totalClassPages}
                      </span>
                      <button
                        onClick={() => setUpcomingClassPage(prev => Math.min(totalClassPages - 1, prev + 1))}
                        disabled={upcomingClassPage >= totalClassPages - 1}
                        style={{
                          padding: '8px 16px',
                          backgroundColor: upcomingClassPage >= totalClassPages - 1 ? '#e9ecef' : '#c85716',
                          color: upcomingClassPage >= totalClassPages - 1 ? '#6c757d' : '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: upcomingClassPage >= totalClassPages - 1 ? 'not-allowed' : 'pointer',
                          fontSize: '0.9rem',
                          fontWeight: '500',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem'
                        }}
                      >
                        Next
                        <i className="bi bi-chevron-right"></i>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <ChatWidget userType="student" />
    </div>
  );
}

export default StudentDashboard;
