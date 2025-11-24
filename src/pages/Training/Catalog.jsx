import React, { useMemo, useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { coursesData } from './coursesData'
import { getAllCourses, getCourseInstructor } from '../../utils/courseManagement'
import { getCurrentUser, isAuthenticated, isTeacher, isStudent, isGeneralAdmin } from '../../utils/auth'
import ChatWidget from '../../components/ChatWidget'

function TrainingCatalog() {
  const navigate = useNavigate()
  const [allCourses, setAllCourses] = useState(coursesData)
  const [query, setQuery] = useState('')
  const [selectedTopics, setSelectedTopics] = useState([])
  const [skillLevel, setSkillLevel] = useState('')
  const [rating, setRating] = useState('')
  const [sortBy, setSortBy] = useState('Most Relevant')
  const [currentPage, setCurrentPage] = useState(1)
  const [showAllTopics, setShowAllTopics] = useState(false)
  const [currentUser, setCurrentUser] = useState(getCurrentUser())
  const coursesPerPage = 12

  // Load teacher-created courses and merge with default courses
  useEffect(() => {
    const teacherCourses = getAllCourses()
    // Merge teacher courses with default courses, teacher courses take precedence if same ID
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
  }, [])

  const isTeacherOwnedCourse = (course) => {
    if (!course || !course.createdBy) return false
    if (course.createdByRole) {
      return course.createdByRole === 'teacher'
    }
    return typeof course.createdBy === 'string' && course.createdBy.startsWith('teacher-')
  }

  const canTeacherEditCourse = (course) => {
    if (!isTeacher() || !currentUser?.id) {
      return false
    }
    return course?.createdBy === currentUser.id
  }

  const canAdminEditCourse = (course) => {
    if (!isGeneralAdmin()) return false
    return !isTeacherOwnedCourse(course)
  }

  const handleEditCourseClick = (event, course, role) => {
    event.preventDefault()
    event.stopPropagation()
    if (!course?.id) return
    if (role === 'teacher') {
      navigate(`/training/teacher-courses?editCourse=${course.id}`)
    } else {
      navigate(`/training/course-moderation?editCourse=${course.id}`)
    }
  }

  useEffect(() => {
    const handleUserChange = () => {
      setCurrentUser(getCurrentUser())
    }
    window.addEventListener('userLogin', handleUserChange)
    window.addEventListener('userLogout', handleUserChange)
    return () => {
      window.removeEventListener('userLogin', handleUserChange)
      window.removeEventListener('userLogout', handleUserChange)
    }
  }, [])

  // Get unique topics/categories from courses dynamically
  const allTopics = useMemo(() => {
    const categories = [...new Set(allCourses.map(course => course.category))]
    return categories.sort()
  }, [allCourses])

  // Determine which topics to show (first 4 if not showing all, otherwise all)
  const topicsToShow = useMemo(() => {
    const initialCount = 4
    if (showAllTopics || allTopics.length <= initialCount) {
      return allTopics
    }
    return allTopics.slice(0, initialCount)
  }, [allTopics, showAllTopics])

  // Filter courses
  const filtered = useMemo(() => {
    let result = allCourses.filter(c => {
      const instructorName = getCourseInstructor(c.id) || c.teacher || ''
      const matchesQuery = !query || c.title.toLowerCase().includes(query.toLowerCase()) || 
                          instructorName.toLowerCase().includes(query.toLowerCase()) ||
                          c.description.toLowerCase().includes(query.toLowerCase())
      
      const matchesTopic = selectedTopics.length === 0 || selectedTopics.includes(c.category)
      
      const matchesLevel = !skillLevel || c.level === skillLevel
      
      const matchesRating = !rating || c.rating >= parseFloat(rating)
      
      return matchesQuery && matchesTopic && matchesLevel && matchesRating
    })

    // Sort courses
    if (sortBy === 'Most Relevant') {
      // Sort by relevance (rating * ratingCount for popularity)
      result.sort((a, b) => (b.rating * b.ratingCount) - (a.rating * a.ratingCount))
    } else if (sortBy === 'Highest Rated') {
      result.sort((a, b) => b.rating - a.rating)
    } else if (sortBy === 'Newest') {
      result.sort((a, b) => b.id - a.id)
    }

    return result
  }, [allCourses, query, selectedTopics, skillLevel, rating, sortBy])

  // Pagination
  const totalPages = Math.ceil(filtered.length / coursesPerPage)
  const startIndex = (currentPage - 1) * coursesPerPage
  const paginatedCourses = filtered.slice(startIndex, startIndex + coursesPerPage)

  const handleTopicToggle = (topic) => {
    setSelectedTopics(prev => 
      prev.includes(topic) 
        ? prev.filter(t => t !== topic)
        : [...prev, topic]
    )
    setCurrentPage(1)
  }

  const clearAllFilters = () => {
    setSelectedTopics([])
    setSkillLevel('')
    setRating('')
    setQuery('')
    setCurrentPage(1)
  }

  const handlePageChange = (page) => {
    setCurrentPage(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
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

  return (
    <div style={{ backgroundColor: '#f8f9fa', minHeight: '100vh', paddingTop: '150px', paddingBottom: '3rem' }}>
      <div className="container" style={{ maxWidth: '1400px' }}>
        {/* Header Section */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: '700', color: '#110a06', marginBottom: '0.5rem' }}>
            Explore All Courses
          </h1>
          <p style={{ fontSize: '1.1rem', color: '#6c757d', marginBottom: '1.5rem' }}>
            Join live Zoom sessions taught by expert instructors and learn interactively with real-time Q&A.
          </p>
          
          {/* Search Bar */}
          <div style={{ position: 'relative', maxWidth: '600px' }}>
            <i className="bi bi-search" style={{ 
              position: 'absolute', 
              left: '15px', 
              top: '50%', 
              transform: 'translateY(-50%)',
              color: '#6c757d',
              fontSize: '1.1rem'
            }}></i>
            <input
              type="text"
              className="form-control"
              placeholder="Search for courses, software, or instructors..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setCurrentPage(1)
              }}
              style={{
                paddingLeft: '45px',
                padding: '12px 15px 12px 45px',
                fontSize: '1rem',
                border: '1px solid #dee2e6',
                borderRadius: '8px',
                backgroundColor: '#ffffff'
              }}
            />
          </div>
        </div>

        <div className="row g-4">
          {/* Sidebar Filters */}
          <div className="col-lg-3">
            <div style={{ 
              backgroundColor: '#ffffff', 
              padding: '1.5rem', 
              borderRadius: '8px',
              border: '1px solid #e9ecef',
              position: 'sticky',
              top: '20px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h5 style={{ margin: 0, fontWeight: '600', color: '#110a06' }}>Filters</h5>
                <button
                  onClick={clearAllFilters}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#c85716',
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    fontWeight: '500'
                  }}
                >
                  Clear All
                </button>
              </div>

              {/* Topic Filter */}
              <div style={{ marginBottom: '2rem' }}>
                <h6 style={{ marginBottom: '1rem', fontWeight: '600', color: '#110a06', fontSize: '0.95rem' }}>Topic</h6>
                {topicsToShow.map(topic => (
                  <div key={topic} style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: '0.9rem' }}>
                      <input
                        type="checkbox"
                        checked={selectedTopics.includes(topic)}
                        onChange={() => handleTopicToggle(topic)}
                        style={{ marginRight: '0.5rem', cursor: 'pointer' }}
                      />
                      <span style={{ color: '#1a1715' }}>{topic}</span>
                    </label>
                  </div>
                ))}
                {allTopics.length > 4 && (
                  <button
                    onClick={() => setShowAllTopics(!showAllTopics)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#c85716',
                      fontSize: '0.85rem',
                      textDecoration: 'none',
                      cursor: 'pointer',
                      padding: '0',
                      marginTop: '0.5rem'
                    }}
                  >
                    {showAllTopics ? 'Show less' : 'Show more'}
                  </button>
                )}
              </div>

              {/* Skill Level Filter */}
              <div style={{ marginBottom: '2rem' }}>
                <h6 style={{ marginBottom: '1rem', fontWeight: '600', color: '#110a06', fontSize: '0.95rem' }}>Skill Level</h6>
                {['Beginner', 'Intermediate', 'Advanced'].map(level => (
                  <div key={level} style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: '0.9rem' }}>
                      <input
                        type="radio"
                        name="skillLevel"
                        value={level}
                        checked={skillLevel === level}
                        onChange={(e) => {
                          setSkillLevel(e.target.value)
                          setCurrentPage(1)
                        }}
                        style={{ marginRight: '0.5rem', cursor: 'pointer' }}
                      />
                      <span style={{ color: '#1a1715' }}>{level}</span>
                    </label>
                  </div>
                ))}
              </div>

              {/* Rating Filter */}
              <div>
                <h6 style={{ marginBottom: '1rem', fontWeight: '600', color: '#110a06', fontSize: '0.95rem' }}>Rating</h6>
                {['4.5', '4.0', '3.5'].map(ratingValue => (
                  <div key={ratingValue} style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: '0.9rem' }}>
                      <input
                        type="radio"
                        name="rating"
                        value={ratingValue}
                        checked={rating === ratingValue}
                        onChange={(e) => {
                          setRating(e.target.value)
                          setCurrentPage(1)
                        }}
                        style={{ marginRight: '0.5rem', cursor: 'pointer' }}
                      />
                      <span style={{ color: '#1a1715' }}>
                        {ratingValue} & up
                        <span style={{ marginLeft: '0.5rem' }}>
                          {renderStars(parseFloat(ratingValue))}
                        </span>
                      </span>
                    </label>
                  </div>
                ))}
              </div>
            </div>
            </div>

          {/* Main Content */}
          <div className="col-lg-9">
            {/* Results Summary and Sort */}
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              marginBottom: '1.5rem',
              flexWrap: 'wrap',
              gap: '1rem'
            }}>
              <p style={{ margin: 0, color: '#6c757d', fontSize: '0.95rem' }}>
                Showing {startIndex + 1}-{Math.min(startIndex + coursesPerPage, filtered.length)} of {filtered.length} results
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label style={{ margin: 0, color: '#1a1715', fontSize: '0.95rem' }}>Sort by:</label>
                <select
                  className="form-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    fontSize: '0.9rem',
                    border: '1px solid #dee2e6',
                    borderRadius: '6px',
                    backgroundColor: '#ffffff',
                    cursor: 'pointer',
                    minWidth: '150px'
                  }}
                >
                  <option>Most Relevant</option>
                  <option>Highest Rated</option>
                  <option>Newest</option>
              </select>
            </div>
          </div>

            {/* Course Grid */}
          <div className="row g-4">
              {paginatedCourses.map((course) => {
                const currentPrice = course.price ?? course.originalPrice ?? 0
                const originalPrice = course.originalPrice ?? course.price ?? 0
                const hasDiscount = originalPrice > currentPrice
                const discountPercentage = hasDiscount
                  ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
                  : 0
                const teacherCanEdit = canTeacherEditCourse(course)
                const adminCanEdit = canAdminEditCourse(course)
                const showEditButton = teacherCanEdit || adminCanEdit
                return (
                  <div className="col-lg-4 col-md-6" key={course.id}>
                    <Link 
                      to={`/training/course/${course.id}`}
                      style={{ textDecoration: 'none', color: 'inherit' }}
                    >
                      <div style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '8px',
                        overflow: 'hidden',
                        border: '1px solid #e9ecef',
                        transition: 'transform 0.2s, box-shadow 0.2s',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        cursor: 'pointer',
                        position: 'relative'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-4px)'
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)'
                        e.currentTarget.style.boxShadow = 'none'
                      }}
                      >
                        {showEditButton && (
                          <button
                            onClick={(event) => handleEditCourseClick(event, course, teacherCanEdit ? 'teacher' : 'admin')}
                            style={{
                              position: 'absolute',
                              top: '12px',
                              right: '12px',
                              zIndex: 5,
                              padding: '0.35rem 0.9rem',
                              borderRadius: '999px',
                              border: 'none',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              color: '#ffffff',
                              backgroundColor: teacherCanEdit ? '#0d6efd' : '#c85716',
                              boxShadow: '0 4px 10px rgba(0,0,0,0.15)',
                              cursor: 'pointer'
                            }}
                          >
                            Edit
                          </button>
                        )}
                        {/* Course Image */}
                        <div style={{ position: 'relative', width: '100%', height: '180px', overflow: 'hidden' }}>
                          <img
                            src={course.image}
                            alt={course.title}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover'
                            }}
                          />
                          {course.badge && (
                            <span style={{
                              position: 'absolute',
                              top: '10px',
                              left: '10px',
                              padding: '4px 10px',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: '600',
                              backgroundColor: course.badge === 'Bestseller' ? '#0dcaf0' : '#fd7e14',
                              color: '#ffffff'
                            }}>
                              {course.badge}
                            </span>
                          )}
                        </div>

                        {/* Course Content */}
                        <div style={{ padding: '1.25rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                          <h5 style={{
                            fontSize: '1.1rem',
                            fontWeight: '600',
                            color: '#110a06',
                            marginBottom: '0.5rem',
                            lineHeight: '1.4',
                            minHeight: '3em'
                          }}>
                            {course.title}
                          </h5>
                          <p style={{
                            fontSize: '0.85rem',
                            color: '#6c757d',
                            marginBottom: '0.75rem'
                          }}>
                            {getCourseInstructor(course.id) || course.teacher}
                          </p>
                          {course.rating > 0 ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                              <span style={{ fontWeight: '600', color: '#110a06' }}>
                                {course.rating}
                              </span>
                              <div style={{ display: 'flex', gap: '2px' }}>
                                {renderStars(course.rating)}
                              </div>
                              <span style={{ fontSize: '0.85rem', color: '#6c757d' }}>
                                ({course.ratingCount.toLocaleString()})
                              </span>
                            </div>
                          ) : (
                            <div style={{ marginBottom: '0.75rem' }}>
                              <span style={{ fontSize: '0.85rem', color: '#6c757d' }}>
                                No ratings yet
                              </span>
                            </div>
                          )}
                          
                          {/* Price */}
                          <div style={{ marginBottom: '0.75rem' }}>
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '1.2rem', fontWeight: '700', color: '#110a06' }}>
                                PKR {currentPrice.toLocaleString()}
                              </span>
                              {hasDiscount && (
                                <span style={{ fontSize: '0.9rem', color: '#6c757d', textDecoration: 'line-through' }}>
                                  PKR {originalPrice.toLocaleString()}
                                </span>
                              )}
                              {hasDiscount && discountPercentage > 0 && (
                                <span style={{ 
                                  fontSize: '0.75rem', 
                                  color: '#ffffff', 
                                  backgroundColor: '#c85716',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  fontWeight: '600'
                                }}>
                                  {discountPercentage}% OFF
                                </span>
                              )}
                            </div>
                  </div>

                          <p style={{
                            fontSize: '0.9rem',
                            color: '#495057',
                            lineHeight: '1.5',
                            marginBottom: '1rem',
                            flex: 1
                          }}>
                            {course.description.length > 100 
                              ? `${course.description.substring(0, 100)}...` 
                              : course.description}
                          </p>
                  </div>
                </div>
                    </Link>
                  </div>
                )
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (() => {
              const getPageNumbers = () => {
                const pages = []
                const maxPages = 7
                
                if (totalPages <= maxPages) {
                  for (let i = 1; i <= totalPages; i++) {
                    pages.push(i)
                  }
                } else {
                  if (currentPage <= 4) {
                    for (let i = 1; i <= 5; i++) {
                      pages.push(i)
                    }
                    pages.push('ellipsis')
                    pages.push(totalPages)
                  } else if (currentPage >= totalPages - 3) {
                    pages.push(1)
                    pages.push('ellipsis')
                    for (let i = totalPages - 4; i <= totalPages; i++) {
                      pages.push(i)
                    }
                  } else {
                    pages.push(1)
                    pages.push('ellipsis')
                    for (let i = currentPage - 1; i <= currentPage + 1; i++) {
                      pages.push(i)
                    }
                    pages.push('ellipsis')
                    pages.push(totalPages)
                  }
                }
                return pages
              }
              
              const pageNumbers = getPageNumbers()
              
              return (
                <div style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginTop: '3rem',
                  flexWrap: 'wrap'
                }}>
                  <button
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    style={{
                      padding: '8px 12px',
                      border: '1px solid #dee2e6',
                      borderRadius: '6px',
                      backgroundColor: currentPage === 1 ? '#f8f9fa' : '#ffffff',
                      color: currentPage === 1 ? '#adb5bd' : '#1a1715',
                      cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                      fontSize: '0.9rem'
                    }}
                  >
                    <i className="bi bi-chevron-left"></i>
                  </button>
                  
                  {pageNumbers.map((pageNum, index) => {
                    if (pageNum === 'ellipsis') {
                      return (
                        <span key={`ellipsis-${index}`} style={{ padding: '0 4px', color: '#6c757d' }}>
                          ...
                        </span>
                      )
                    }
                    
                    return (
                      <button
                        key={pageNum}
                        onClick={() => handlePageChange(pageNum)}
                        style={{
                          padding: '8px 12px',
                          border: '1px solid #dee2e6',
                          borderRadius: '6px',
                          backgroundColor: currentPage === pageNum ? '#c85716' : '#ffffff',
                          color: currentPage === pageNum ? '#ffffff' : '#1a1715',
                          cursor: 'pointer',
                          fontSize: '0.9rem',
                          fontWeight: currentPage === pageNum ? '600' : '400',
                          minWidth: '40px'
                        }}
                      >
                        {pageNum}
                      </button>
                    )
                  })}
                  
                  <button
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    style={{
                      padding: '8px 12px',
                      border: '1px solid #dee2e6',
                      borderRadius: '6px',
                      backgroundColor: currentPage === totalPages ? '#f8f9fa' : '#ffffff',
                      color: currentPage === totalPages ? '#adb5bd' : '#1a1715',
                      cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                      fontSize: '0.9rem'
                    }}
                  >
                    <i className="bi bi-chevron-right"></i>
                  </button>
              </div>
              )
            })()}

            {paginatedCourses.length === 0 && (
              <div style={{
                textAlign: 'center',
                padding: '3rem',
                backgroundColor: '#ffffff',
                borderRadius: '8px',
                border: '1px solid #e9ecef'
              }}>
                <p style={{ color: '#6c757d', fontSize: '1.1rem' }}>No courses match your filters.</p>
              </div>
            )}
          </div>
        </div>
      </div>
      {isAuthenticated() && (isTeacher() || isStudent()) && (
        <ChatWidget userType={isTeacher() ? 'teacher' : 'student'} />
      )}
    </div>
  )
}

export default TrainingCatalog
