import React, { useMemo, useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { coursesData } from './coursesData'
import { getAllCourses, getCourseInstructor, getInstructorAssignments } from '../../utils/courseManagement'
import { isAuthenticated, isTeacher, isStudent, getCurrentUser } from '../../utils/auth'
import { getEnrolledCourses } from '../../utils/courseEnrollment'
import ChatWidget from '../../components/ChatWidget'

function CourseDetail() {
  const { id } = useParams()
  const [expandedSections, setExpandedSections] = useState(new Set())
  const [allExpanded, setAllExpanded] = useState(false)
  const [allCourses, setAllCourses] = useState(coursesData)
  const [teacherCoursesFull, setTeacherCoursesFull] = useState([])

  // Load teacher-created courses and merge with default courses
  useEffect(() => {
    const teacherCourses = getAllCourses()
    const merged = [...coursesData]
    teacherCourses.forEach(teacherCourse => {
      const existingIndex = merged.findIndex(c => c.id === teacherCourse.id)
      if (existingIndex >= 0) {
        merged[existingIndex] = { ...merged[existingIndex], ...teacherCourse }
      } else {
        merged.push(teacherCourse)
      }
    })
    setAllCourses(merged)
    const allTeacherCourses = getAllCourses(true)
    setTeacherCoursesFull(allTeacherCourses)
  }, [])

  const course = useMemo(() => {
    const courseId = parseInt(id)
    const baseCourse = allCourses.find(c => c.id === courseId)

    if (baseCourse && (!baseCourse.status || baseCourse.status === 'approved')) {
      return baseCourse
    }

    const fallbackCourse = teacherCoursesFull.find(c => c.id === courseId)

    if (!fallbackCourse) {
      return baseCourse
    }

    if (fallbackCourse.status === 'approved' || !fallbackCourse.status) {
      return fallbackCourse
    }

    const currentUser = getCurrentUser()
    const userIsCreator = currentUser && fallbackCourse.createdBy === currentUser.id

    if (userIsCreator) {
      return fallbackCourse
    }

    return baseCourse
  }, [id, allCourses, teacherCoursesFull])

  // Format date from YYYY-MM-DD to MM/DD/YYYY
  const formatDate = (dateString) => {
    if (!dateString) return '11/9/2025' // Default fallback
    const date = new Date(dateString)
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    const year = date.getFullYear()
    return `${month}/${day}/${year}`
  }

  const toggleSection = (index) => {
    if (!course) return
    const newExpanded = new Set(expandedSections)
    if (newExpanded.has(index)) {
      newExpanded.delete(index)
    } else {
      newExpanded.add(index)
    }
    setExpandedSections(newExpanded)
    // Update allExpanded state based on whether all sections are expanded
    if (newExpanded.size === course.sections.length) {
      setAllExpanded(true)
    } else {
      setAllExpanded(false)
    }
  }

  const toggleAllSections = () => {
    if (allExpanded) {
      setExpandedSections(new Set())
      setAllExpanded(false)
    } else {
      setExpandedSections(new Set(course.sections.map((_, index) => index)))
      setAllExpanded(true)
    }
  }

  const renderStars = (rating) => {
    const fullStars = Math.floor(rating)
    const hasHalfStar = rating % 1 >= 0.5
    const stars = []
    
    for (let i = 0; i < fullStars; i++) {
      stars.push(<i key={i} className="bi bi-star-fill text-warning"></i>)
    }
    if (hasHalfStar) {
      stars.push(<i key="half" className="bi bi-star-half text-warning"></i>)
    }
    const emptyStars = 5 - Math.ceil(rating)
    for (let i = 0; i < emptyStars; i++) {
      stars.push(<i key={`empty-${i}`} className="bi bi-star text-warning"></i>)
    }
    
    return stars
  }

  const getIconForType = (type) => {
    switch(type) {
      case 'video':
        return 'bi-play-circle'
      case 'quiz':
        return 'bi-question-circle'
      case 'assignment':
        return 'bi-file-earmark-text'
      case 'resource':
        return 'bi-file-earmark'
      default:
        return 'bi-play-circle'
    }
  }
  
  // Initialize first section as expanded by default
  useEffect(() => {
    if (course && course.sections.length > 0) {
      setExpandedSections(new Set([0]))
    }
  }, [course])

  const currentUser = getCurrentUser()
  const isCourseOwner = currentUser && course?.createdBy === currentUser.id
  
  // Check enrollment status for the course
  const enrollmentStatus = useMemo(() => {
    if (!isAuthenticated() || !isStudent() || !currentUser || !course) return null
    const enrollments = getEnrolledCourses()
    const enrollment = enrollments.find(e => e.courseId === course.id)
    
    if (!enrollment) return null
    
    if ((enrollment.progress || 0) >= 100) {
      return 'completed'
    } else if (enrollment.status === 'pending') {
      return 'pending'
    } else if (enrollment.status === 'active') {
      return 'active'
    }
    
    return null
  }, [course, currentUser])
  
  const isCourseCompleted = enrollmentStatus === 'completed'
  const isPendingApproval = enrollmentStatus === 'pending'
  const isEnrolled = enrollmentStatus === 'active'

  if (!course) {
    return (
      <div style={{ paddingTop: '150px', minHeight: '100vh', textAlign: 'center' }}>
        <h1>Course not found</h1>
        <Link to="/training/catalog">Back to Catalog</Link>
      </div>
    )
  }

  if (isCourseOwner && course.status && course.status !== 'approved') {
    return (
      <div style={{ paddingTop: '150px', minHeight: '100vh', backgroundColor: '#f8f9fa' }}>
        <div className="container" style={{ maxWidth: '800px', textAlign: 'center' }}>
          <div style={{
            backgroundColor: '#fff3cd',
            border: '1px solid #ffe69c',
            borderRadius: '12px',
            padding: '2rem',
            boxShadow: '0 6px 20px rgba(0,0,0,0.08)'
          }}>
            <i className="bi bi-clock-history" style={{ fontSize: '3rem', color: '#c85716', marginBottom: '1rem' }}></i>
            <h1 style={{ fontSize: '2rem', color: '#110a06', marginBottom: '0.75rem' }}>
              Your course is currently pending
            </h1>
            <p style={{ fontSize: '1rem', color: '#6c757d', marginBottom: '1.5rem' }}>
              Once a general admin reviews and approves <strong>{course.title}</strong>, it will appear in the catalog like any other course. You can continue editing it from the Manage Courses section if needed.
            </p>
            <Link
              to="/training/teacher-courses?tab=created"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1.5rem',
                backgroundColor: '#c85716',
                color: '#ffffff',
                textDecoration: 'none',
                borderRadius: '6px',
                fontWeight: '600'
              }}
            >
              Go to Manage Courses
              <i className="bi bi-arrow-right"></i>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const currentPrice = course.price ?? course.originalPrice ?? 0
  const originalPrice = course.originalPrice ?? course.price ?? 0
  const hasDiscount = originalPrice > currentPrice
  const discountPercentage = hasDiscount
    ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
    : 0

  // Get instructor name and ID
  const assignedInstructorName = getCourseInstructor(course.id)
  const instructorName = assignedInstructorName || course.teacher || 'Expert Instructor'
  
  // Get teacher ID for the course
  // Note: Courses created by moderators/admins should NOT be treated as having a teacher assigned
  const getTeacherId = () => {
    // First check instructor assignments (this is the primary way to assign instructors)
    const assignments = getInstructorAssignments()
    const assignment = assignments[course.id]
    if (assignment && assignment.teacherId) {
      return assignment.teacherId
    }
    
    // Then check if it's a teacher-created course (not moderator-created)
    const teacherCourses = getAllCourses(true) // Include all courses to check createdByRole
    const teacherCourse = teacherCourses.find(c => c.id === course.id)
    if (teacherCourse && teacherCourse.createdBy) {
      // Only return createdBy if the course was created by a teacher, not an admin/moderator
      const createdByRole = teacherCourse.createdByRole
      // If createdByRole is explicitly 'teacher', or if createdBy starts with 'teacher-', it's a teacher-created course
      const isTeacherCreated = createdByRole === 'teacher' || 
                               (typeof teacherCourse.createdBy === 'string' && teacherCourse.createdBy.startsWith('teacher-'))
      
      if (isTeacherCreated) {
        return teacherCourse.createdBy
      }
      // If it's admin-created (createdByRole === 'admin' or no createdByRole), return null
      // This ensures moderator-created courses behave like default courses without assigned teachers
    }
    
    return null
  }
  
  const teacherId = getTeacherId()
  const hasInstructorAssigned = Boolean(assignedInstructorName || teacherId)
  const lastUpdated = course.lastUpdated ? formatDate(course.lastUpdated) : '11/9/2025'
  const language = course.language || 'English'
  const accessDuration = course.accessDuration || '2 Years'

  return (
    <div style={{ backgroundColor: '#f8f9fa', minHeight: '100vh', paddingTop: '150px', paddingBottom: '3rem' }}>
      <div className="container" style={{ maxWidth: '1400px' }}>
        {/* Breadcrumb */}
        <nav style={{ marginBottom: '1rem' }}>
          <Link to="/training/catalog" style={{ color: '#6c757d', textDecoration: 'none' }}>
            Training
          </Link>
          <span style={{ margin: '0 8px', color: '#6c757d' }}> &gt; </span>
          <Link to="/training/catalog" style={{ color: '#6c757d', textDecoration: 'none' }}>
            Courses
          </Link>
          <span style={{ margin: '0 8px', color: '#6c757d' }}> &gt; </span>
          <span style={{ color: '#110a06' }}>{course.title}</span>
        </nav>

        <div className="row g-4">
          {/* Left Column - Main Content */}
          <div className="col-lg-8">
            {/* Course Title and Metadata */}
            <div style={{ marginBottom: '2rem' }}>
              <h1 style={{ fontSize: '2rem', fontWeight: '700', color: '#110a06', marginBottom: '1rem' }}>
                {course.title}
              </h1>
              <p style={{ fontSize: '1.1rem', color: '#495057', marginBottom: '1rem', lineHeight: '1.6' }}>
                {course.description}
              </p>
              <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                <div>
                  <span style={{ color: '#6c757d', fontSize: '0.9rem' }}>Taught by </span>
                  {teacherId && hasInstructorAssigned ? (
                    <Link
                      to={`/training/teacher/${teacherId}`}
                      style={{
                        color: '#c85716',
                        fontWeight: '500',
                        textDecoration: 'none',
                        transition: 'color 0.2s',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.color = '#a0450f'
                        e.currentTarget.style.textDecoration = 'underline'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.color = '#c85716'
                        e.currentTarget.style.textDecoration = 'none'
                      }}
                    >
                      {instructorName}
                    </Link>
                  ) : hasInstructorAssigned ? (
                    <span style={{ color: '#c85716', fontWeight: '500' }}>{instructorName}</span>
                  ) : (
                    <span style={{ color: '#6c757d', fontStyle: 'italic' }}>Not assigned yet</span>
                  )}
                </div>
                <div>
                  <span style={{ color: '#6c757d', fontSize: '0.9rem' }}>Last updated </span>
                  <span style={{ color: '#110a06' }}>{lastUpdated}</span>
                </div>
                <div>
                  <span style={{ color: '#6c757d', fontSize: '0.9rem' }}>Language: </span>
                  <span style={{ color: '#110a06' }}>{language}</span>
                </div>
              </div>
              {course.rating > 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                  <span style={{ fontWeight: '600', color: '#110a06' }}>{course.rating}</span>
                  <div style={{ display: 'flex', gap: '2px' }}>
                    {renderStars(course.rating)}
                  </div>
                  <span style={{ fontSize: '0.9rem', color: '#6c757d' }}>
                    ({course.ratingCount.toLocaleString()} ratings)
                  </span>
                </div>
              ) : (
                <div style={{ marginBottom: '1rem' }}>
                  <span style={{ fontSize: '0.9rem', color: '#6c757d' }}>
                    No ratings yet
                  </span>
                </div>
              )}
            </div>

            {/* What you'll learn */}
            <div style={{ 
              backgroundColor: '#ffffff', 
              padding: '1.5rem', 
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              marginBottom: '2rem'
            }}>
              <h3 style={{ fontSize: '1.3rem', fontWeight: '600', color: '#110a06', marginBottom: '1rem' }}>
                What you'll learn
              </h3>
              <div className="row g-3">
                {course.learnings.map((learning, index) => (
                  <div key={index} className="col-md-6" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <i className="bi bi-check-circle-fill" style={{ color: '#198754', fontSize: '1.1rem', marginTop: '2px', flexShrink: 0 }}></i>
                    <span style={{ color: '#1a1715', fontSize: '0.95rem' }}>{learning}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Course content */}
            <div style={{ 
              backgroundColor: '#ffffff', 
              padding: '1.5rem', 
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              marginBottom: '2rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.3rem', fontWeight: '600', color: '#110a06', margin: 0 }}>
                  Course content
                </h3>
                <button
                  onClick={toggleAllSections}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#c85716',
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    textDecoration: 'none',
                    fontWeight: '500'
                  }}
                >
                  {allExpanded ? 'Collapse all sections' : 'Expand all sections'}
                </button>
              </div>
              <p style={{ color: '#6c757d', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
                {course.sections.length} modules • {course.totalLectures} live sessions • {course.totalDuration} total duration
              </p>
              <div style={{ 
                backgroundColor: '#e7f3ff', 
                padding: '1rem', 
                borderRadius: '6px', 
                marginBottom: '1.5rem',
                border: '1px solid #b3d9ff'
              }}>
                <p style={{ margin: 0, fontSize: '0.9rem', color: '#004085' }}>
                  <i className="bi bi-camera-video" style={{ marginRight: '0.5rem' }}></i>
                  This course is taught live via Zoom. You'll receive meeting links and schedule details after enrollment.
                </p>
              </div>
              <div style={{ borderTop: '1px solid #e9ecef', paddingTop: '1rem' }}>
                {course.sections.map((section, index) => {
                  const isExpanded = expandedSections.has(index)
                  const hasItems = section.items && section.items.length > 0
                  
                  return (
                    <div key={index} style={{ marginBottom: '1rem', borderBottom: '1px solid #f0f0f0', paddingBottom: '1rem' }}>
                      <div 
                        style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center',
                          cursor: 'pointer',
                          padding: '0.5rem 0',
                          userSelect: 'none'
                        }}
                        onClick={() => toggleSection(index)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1 }}>
                          <i 
                            className={`bi ${isExpanded ? 'bi-chevron-down' : 'bi-chevron-right'}`} 
                            style={{ 
                              color: '#6c757d', 
                              fontSize: '0.85rem',
                              transition: 'transform 0.2s',
                              width: '16px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          ></i>
                          <span style={{ fontWeight: '500', color: '#110a06', fontSize: '0.95rem' }}>
                            {section.title}
                          </span>
                        </div>
                        <span style={{ color: '#6c757d', fontSize: '0.9rem' }}>
                          {section.lectures} {section.lectures === 1 ? 'session' : 'sessions'} • {section.duration}
                        </span>
                      </div>
                      
                      {/* Expanded content with topics covered */}
                      {isExpanded && hasItems && (
                        <div style={{ 
                          marginTop: '0.75rem',
                          marginLeft: '0',
                          paddingLeft: '2rem',
                          backgroundColor: '#f8f9fa',
                          padding: '1rem',
                          borderRadius: '6px'
                        }}>
                          <p style={{ fontSize: '0.85rem', color: '#6c757d', marginBottom: '0.75rem', fontWeight: '500' }}>
                            Topics covered in this module:
                          </p>
                          <ul style={{ margin: 0, paddingLeft: '1.5rem', color: '#1a1715' }}>
                            {section.items.map((item, itemIndex) => (
                              <li key={itemIndex} style={{ fontSize: '0.9rem', marginBottom: '0.5rem' }}>
                                {item.title}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Requirements */}
            <div style={{ 
              backgroundColor: '#ffffff', 
              padding: '1.5rem', 
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              marginBottom: '2rem'
            }}>
              <h3 style={{ fontSize: '1.3rem', fontWeight: '600', color: '#110a06', marginBottom: '1rem' }}>
                Requirements
              </h3>
              <ul style={{ margin: 0, paddingLeft: '1.5rem', color: '#1a1715' }}>
                {course.requirements.map((req, index) => (
                  <li key={index} style={{ marginBottom: '0.5rem', fontSize: '0.95rem' }}>{req}</li>
                ))}
              </ul>
            </div>

            {/* Description */}
            <div style={{ 
              backgroundColor: '#ffffff', 
              padding: '1.5rem', 
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              marginBottom: '2rem'
            }}>
              <h3 style={{ fontSize: '1.3rem', fontWeight: '600', color: '#110a06', marginBottom: '1rem' }}>
                Description
              </h3>
              <p style={{ color: '#1a1715', fontSize: '0.95rem', lineHeight: '1.7', margin: 0 }}>
                {course.fullDescription}
              </p>
            </div>
          </div>

          {/* Right Column - Course Card */}
          <div className="col-lg-4">
            <div style={{ 
              backgroundColor: '#ffffff', 
              padding: '1.5rem', 
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              position: 'sticky',
              top: '120px'
            }}>
            {/* Course Image */}
            <div style={{ position: 'relative', width: '100%', marginBottom: '1.5rem', borderRadius: '8px', overflow: 'hidden' }}>
              <img
                src={course.image}
                alt={course.title}
                style={{
                  width: '100%',
                  height: '200px',
                  objectFit: 'cover'
                }}
              />
              <div style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                backgroundColor: 'rgba(200, 87, 22, 0.9)',
                padding: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem'
              }}>
                <i className="bi bi-camera-video" style={{ color: '#ffffff', fontSize: '1.2rem' }}></i>
                <span style={{ color: '#ffffff', fontSize: '0.9rem', fontWeight: '500' }}>Live Zoom Sessions</span>
              </div>
            </div>

              {/* Pricing */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '1rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '2rem', fontWeight: '700', color: '#110a06' }}>
                    PKR {currentPrice.toLocaleString()}
                  </span>
                  {hasDiscount && (
                    <>
                      <span style={{ fontSize: '1.1rem', color: '#6c757d', textDecoration: 'line-through' }}>
                        PKR {originalPrice.toLocaleString()}
                      </span>
                      <span style={{ 
                        fontSize: '0.9rem', 
                        color: '#ffffff', 
                        backgroundColor: '#c85716',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontWeight: '600'
                      }}>
                        {discountPercentage}% OFF
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Buy Button / Enrollment Status */}
              {isCourseCompleted ? (
                <button
                  type="button"
                  disabled
                  style={{
                    width: '100%',
                    padding: '12px',
                    fontSize: '1rem',
                    fontWeight: '600',
                    marginBottom: '1rem',
                    backgroundColor: '#198754',
                    borderColor: '#198754',
                    textDecoration: 'none',
                    display: 'block',
                    textAlign: 'center',
                    borderRadius: '6px',
                    color: '#ffffff',
                    cursor: 'default'
                  }}
                >
                  <i className="bi bi-check-circle-fill" style={{ marginRight: '0.5rem' }}></i>
                  Completed
                </button>
              ) : isPendingApproval ? (
                <button
                  type="button"
                  disabled
                  style={{
                    width: '100%',
                    padding: '12px',
                    fontSize: '1rem',
                    fontWeight: '600',
                    marginBottom: '1rem',
                    backgroundColor: '#ffc107',
                    borderColor: '#ffc107',
                    textDecoration: 'none',
                    display: 'block',
                    textAlign: 'center',
                    borderRadius: '6px',
                    color: '#110a06',
                    cursor: 'not-allowed'
                  }}
                >
                  <i className="bi bi-clock-history" style={{ marginRight: '0.5rem' }}></i>
                  Payment Approval Pending
                </button>
              ) : isEnrolled ? (
                <Link
                  to={`/training/course/${course.id}`}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    padding: '12px',
                    fontSize: '1rem',
                    fontWeight: '600',
                    marginBottom: '1rem',
                    backgroundColor: '#0d6efd',
                    borderColor: '#0d6efd',
                    textDecoration: 'none',
                    display: 'block',
                    textAlign: 'center',
                    borderRadius: '6px',
                    color: '#ffffff',
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#0b5ed7'}
                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#0d6efd'}
                >
                  <i  style={{ marginRight: '0.5rem' }}></i>
                  Already Enrolled
                </Link>
              ) : hasInstructorAssigned ? (
                <Link
                  to={`/training/checkout/${course.id}`}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    padding: '12px',
                    fontSize: '1rem',
                    fontWeight: '600',
                    marginBottom: '1rem',
                    backgroundColor: '#c85716',
                    borderColor: '#c85716',
                    textDecoration: 'none',
                    display: 'block',
                    textAlign: 'center',
                    borderRadius: '6px',
                    color: '#ffffff',
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#b04a12'}
                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#c85716'}
                >
                  Buy This Course
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  style={{
                    width: '100%',
                    padding: '12px',
                    fontSize: '1rem',
                    fontWeight: '600',
                    marginBottom: '1rem',
                    backgroundColor: '#adb5bd',
                    borderColor: '#adb5bd',
                    textDecoration: 'none',
                    display: 'block',
                    textAlign: 'center',
                    borderRadius: '6px',
                    color: '#ffffff',
                    cursor: 'not-allowed'
                  }}
                >
                  No Teacher Available
                </button>
              )}

              {/* This course includes */}
              <div style={{ borderTop: '1px solid #e9ecef', paddingTop: '1.5rem' }}>
                <h5 style={{ fontSize: '1rem', fontWeight: '600', color: '#110a06', marginBottom: '1rem' }}>
                  This course includes:
                </h5>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <i className="bi bi-check-circle-fill" style={{ color: '#198754', fontSize: '1rem' }}></i>
                    <span style={{ color: '#1a1715', fontSize: '0.9rem' }}>{course.totalLectures} live Zoom sessions</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <i className="bi bi-check-circle-fill" style={{ color: '#198754', fontSize: '1rem' }}></i>
                    <span style={{ color: '#1a1715', fontSize: '0.9rem' }}>{course.totalDuration} total duration</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <i className="bi bi-check-circle-fill" style={{ color: '#198754', fontSize: '1rem' }}></i>
                    <span style={{ color: '#1a1715', fontSize: '0.9rem' }}>
                      Interactive live teaching with Q&A
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <i className="bi bi-check-circle-fill" style={{ color: '#198754', fontSize: '1rem' }}></i>
                    <span style={{ color: '#1a1715', fontSize: '0.9rem' }}>
                      Live cohort participation (no recordings)
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <i className="bi bi-check-circle-fill" style={{ color: '#198754', fontSize: '1rem' }}></i>
                    <span style={{ color: '#1a1715', fontSize: '0.9rem' }}>Certificate of completion</span>
                  </div>
                </div>
              </div>

              {/* Share Button */}
              <button
                style={{
                  width: '100%',
                  padding: '10px',
                  marginTop: '1.5rem',
                  border: '1px solid #dee2e6',
                  borderRadius: '6px',
                  backgroundColor: '#ffffff',
                  color: '#1a1715',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  fontSize: '0.9rem',
                  fontWeight: '500',
                  transition: 'background-color 0.2s'
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8f9fa'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#ffffff'}
              >
                <i className="bi bi-share"></i>
                Share
              </button>
            </div>
          </div>
        </div>
      </div>
      {isAuthenticated() && (isTeacher() || isStudent()) && (
        <ChatWidget userType={isTeacher() ? 'teacher' : 'student'} />
      )}
    </div>
  )
}

export default CourseDetail
