import { useState, useEffect, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { getAuthUser, getCurrentUser, isAuthenticated, isTeacher, isStudent, isGeneralAdmin, getRegisteredUsers } from '../../utils/auth'
import { getTeacherProfile, getTeacherReviews, addTeacherReview, hasStudentReviewed, getTeacherAverageRating } from '../../utils/teacherProfile'
import { getTeacherCourses, getTeacherStudents } from '../../utils/studentTeacherManagement'
import { getAllCourses, getCoursesByTeacher } from '../../utils/courseManagement'
import { getEnrolledCourses } from '../../utils/courseEnrollment'
import { coursesData } from './coursesData'
import ChatWidget from '../../components/ChatWidget'

function TeacherProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [authState, setAuthState] = useState(getAuthUser())
  const [profileData, setProfileData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('about')
  const [teacherStats, setTeacherStats] = useState({
    studentsEnrolled: 0,
    coursesPublished: 0,
    averageRating: 0
  })
  const [reviewRating, setReviewRating] = useState(0)
  const [reviewText, setReviewText] = useState('')
  const [canReview, setCanReview] = useState(false)
  const [reviews, setReviews] = useState([])
  const [hasReviewed, setHasReviewed] = useState(false)

  // Allow public viewing of teacher profiles (no authentication required)

  useEffect(() => {
    const handleLogin = () => {
      setAuthState(getAuthUser())
    }
    
    const handleLogout = () => {
      setAuthState(getAuthUser())
      navigate('/training/auth')
    }

    window.addEventListener('userLogin', handleLogin)
    window.addEventListener('userLogout', handleLogout)
    
    return () => {
      window.removeEventListener('userLogin', handleLogin)
      window.removeEventListener('userLogout', handleLogout)
    }
  }, [navigate])

  // Function to calculate and update teacher statistics
  const calculateTeacherStats = (profileId) => {
    if (!profileId) return
    
    const courseIds = getTeacherCourses(profileId)
    const allCourses = [...coursesData, ...getAllCourses()]
    const teacherCourses = allCourses.filter(c => courseIds.includes(c.id))
    
    // Get ALL enrolled students (including completed) for accurate count
    const allEnrollments = JSON.parse(localStorage.getItem('student_enrollments') || '[]')
    const teacherEnrollments = allEnrollments.filter(enrollment => 
      courseIds.includes(enrollment.courseId) && 
      (enrollment.status === 'active' || enrollment.status === 'completed')
    )
    
    // Count unique students across all teacher's courses
    const uniqueStudents = new Set(teacherEnrollments.map(e => String(e.studentId)))
    
    // Calculate average rating from reviews
    const avgRating = getTeacherAverageRating(profileId)
    
    setTeacherStats({
      studentsEnrolled: uniqueStudents.size,
      coursesPublished: teacherCourses.length,
      averageRating: avgRating
    })
  }

  useEffect(() => {
    // Load profile data
    const currentUser = getCurrentUser()
    const profileId = id || (currentUser?.id || '1')
    const profile = getTeacherProfile(profileId)
    
    if (profile) {
      // Ensure education is an array and normalize the data
      // Filter out only completely empty/null entries, keep any with at least one field
      let educationArray = []
      if (Array.isArray(profile.education)) {
        educationArray = profile.education.filter(edu => 
          edu && (edu.degree || edu.institution || edu.fieldOfStudy || edu.startDate || edu.endDate)
        )
      } else if (profile.education && typeof profile.education === 'object') {
        // Handle case where education might be a single object instead of array
        educationArray = [profile.education]
      }
      
      const normalizedProfile = {
        ...profile,
        education: educationArray,
        experience: Array.isArray(profile.experience) ? profile.experience : [],
        certificates: Array.isArray(profile.certificates) ? profile.certificates : [],
      }
      console.log('Normalized profile data:', normalizedProfile)
      console.log('Education array:', normalizedProfile.education)
      console.log('Education length:', normalizedProfile.education.length)
      setProfileData(normalizedProfile)
    } else {
      // If no profile found, use basic user data
      const user = getCurrentUser()
      if (user && user.userType === 'teacher') {
        setProfileData({
          fullName: user.name || 'Teacher',
          title: '',
          email: user.email || '',
          aboutMe: '',
          education: [],
          experience: [],
          certificates: [],
        })
      }
    }
    
    // Calculate teacher statistics
    if (profileId) {
      calculateTeacherStats(profileId)

      // Load reviews
      const teacherReviews = getTeacherReviews(profileId)
      setReviews(teacherReviews)
      
      // Calculate average rating from reviews
      const avgRating = getTeacherAverageRating(profileId)
      setTeacherStats(prev => ({
        ...prev,
        averageRating: avgRating
      }))

      // Check if current user can review (has completed a course with 100% progress)
      const currentUser = getCurrentUser()
      if (currentUser && isStudent() && isAuthenticated()) {
        const enrollments = getEnrolledCourses()
        const courseIds = getTeacherCourses(profileId)
        
        // Check if user has any completed course (100% progress) taught by this teacher
        const hasCompletedCourse = enrollments.some(enrollment => 
          courseIds.includes(enrollment.courseId) && 
          enrollment.status === 'active' && 
          enrollment.progress >= 100
        )
        
        setCanReview(hasCompletedCourse)
        
        // Check if student has already reviewed
        const alreadyReviewed = hasStudentReviewed(profileId, currentUser.id)
        setHasReviewed(alreadyReviewed)
      } else {
        setCanReview(false)
        setHasReviewed(false)
      }
    }
    
    setIsLoading(false)
  }, [id])

  // Listen for enrollment and review changes to update stats
  useEffect(() => {
    const profileId = id || (getCurrentUser()?.id || '1')
    
    const handleEnrollmentChange = () => {
      if (profileId) {
        calculateTeacherStats(profileId)
      }
    }
    
    const handleReviewsUpdate = () => {
      if (profileId) {
        const teacherReviews = getTeacherReviews(profileId)
        setReviews(teacherReviews)
        const avgRating = getTeacherAverageRating(profileId)
        setTeacherStats(prev => ({
          ...prev,
          averageRating: avgRating
        }))
      }
    }

    // Listen to enrollment events
    window.addEventListener('enrollmentVerified', handleEnrollmentChange)
    window.addEventListener('studentEnrolled', handleEnrollmentChange)
    window.addEventListener('reviewsUpdated', handleReviewsUpdate)
    
    // Also refresh periodically (every 5 seconds) to catch any changes
    const interval = setInterval(handleEnrollmentChange, 5000)
    
    return () => {
      window.removeEventListener('enrollmentVerified', handleEnrollmentChange)
      window.removeEventListener('studentEnrolled', handleEnrollmentChange)
      window.removeEventListener('reviewsUpdated', handleReviewsUpdate)
      clearInterval(interval)
    }
  }, [id])

  const formatDate = (dateString) => {
    if (!dateString) return ''
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
  }

  const formatDateRange = (startDate, endDate, isCurrent) => {
    const start = formatDate(startDate)
    const end = isCurrent ? 'Present' : formatDate(endDate)
    return `${start} - ${end}`
  }

  // Get areas of expertise from experience
  const areasOfExpertise = useMemo(() => {
    const areas = []
    if (profileData?.experience) {
      profileData.experience.forEach(exp => {
        if (exp.skills && Array.isArray(exp.skills)) {
          areas.push(...exp.skills)
        }
      })
    }
    // Remove duplicates
    return [...new Set(areas)].filter(Boolean)
  }, [profileData])

  if (isLoading) {
    return (
      <div style={{ paddingTop: '150px', textAlign: 'center', minHeight: '50vh' }}>
        <p>Loading profile...</p>
      </div>
    )
  }

  if (!profileData) {
    return (
      <div style={{ paddingTop: '150px', textAlign: 'center', minHeight: '50vh' }}>
        <p style={{ fontSize: '1.1rem', color: '#6c757d', marginBottom: '1rem' }}>
          Profile not found.
        </p>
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
          Back to Catalog
        </Link>
      </div>
    )
  }

  const isOwnProfile = authState.isAuthenticated && 
    authState.user?.userType === 'teacher' && 
    (String(authState.user?.id) === String(id) || (!id && authState.user))
  
  const isStudentView = authState.isAuthenticated && authState.user?.userType === 'student'
  const canViewPaymentModel = isOwnProfile || isGeneralAdmin()

  const profileId = id || (getCurrentUser()?.id || '1')
  const courseIds = getTeacherCourses(profileId)
  const allCourses = [...coursesData, ...getAllCourses()]
  const teacherCourses = allCourses.filter(c => courseIds.includes(c.id))

  return (
    <div style={{ backgroundColor: '#f8f9fa', minHeight: '100vh', paddingTop: '150px', paddingBottom: '3rem' }}>
      <div className="container" style={{ maxWidth: '1400px' }}>
        <div className="row g-4">
          {/* Left Sidebar */}
          <div className="col-lg-4">
            {/* Profile Summary Card */}
            <div style={{
              backgroundColor: '#ffffff',
              padding: '2rem',
              borderRadius: '12px',
              border: '1px solid #e9ecef',
              marginBottom: '1.5rem',
              textAlign: 'center'
            }}>
              {/* Profile Picture */}
              <div style={{
                width: '120px',
                height: '120px',
                borderRadius: '50%',
                overflow: 'hidden',
                margin: '0 auto 1.5rem',
                border: '4px solid #e9ecef'
              }}>
                <img
                  src={profileData.profileImage || `https://ui-avatars.com/api/?name=${encodeURIComponent(profileData.fullName || 'Teacher')}&size=200&background=c85716&color=fff`}
                  alt={profileData.fullName}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover'
                  }}
                />
              </div>

              {/* Name */}
              <h2 style={{
                fontSize: '1.75rem',
                fontWeight: '700',
                color: '#110a06',
                marginBottom: '0.5rem'
              }}>
                {profileData.fullName || 'Teacher'}
              </h2>

              {/* Title */}
              <p style={{
                fontSize: '1rem',
                color: '#6c757d',
                marginBottom: '1rem'
              }}>
                {profileData.title || 'Course Instructor'}
              </p>

              {/* Motto/Description */}
              {profileData.aboutMe && (
                <p style={{
                  fontSize: '0.95rem',
                  color: '#495057',
                  lineHeight: '1.6',
                  marginBottom: '1.5rem',
                  fontStyle: 'italic'
                }}>
                  {profileData.aboutMe.split('\n')[0] || profileData.aboutMe.substring(0, 100)}
                </p>
              )}


              {/* Statistics Card */}
              <div style={{
                backgroundColor: '#f8f9fa',
                padding: '1.25rem',
                borderRadius: '8px',
                border: '1px solid #e9ecef'
              }}>
                {profileData.availability && (
                  <div style={{ marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid #e9ecef' }}>
                    <div style={{ fontSize: '0.85rem', color: '#6c757d', marginBottom: '0.25rem' }}>
                      Availability
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '500', color: '#110a06' }}>
                      {profileData.availability}
                    </div>
                  </div>
                )}
                {canViewPaymentModel && profileData.paymentModel && (
                  <div style={{ marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid #e9ecef' }}>
                    <div style={{ fontSize: '0.85rem', color: '#6c757d', marginBottom: '0.25rem' }}>
                      Payment Model
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '500', color: '#110a06', marginBottom: '0.25rem' }}>
                      {profileData.paymentModel === 'percentage' ? 'Percentage-based (Revenue Share)' : 'Fixed Pay per Course'}
                    </div>
                    
                  </div>
                )}
                <div style={{ marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.85rem', color: '#6c757d', marginBottom: '0.25rem' }}>
                    Students Enrolled
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '700', color: '#110a06' }}>
                    {teacherStats.studentsEnrolled.toLocaleString()}+
                  </div>
                </div>
                <div style={{ marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.85rem', color: '#6c757d', marginBottom: '0.25rem' }}>
                    Courses Published
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '700', color: '#110a06' }}>
                    {teacherStats.coursesPublished}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.85rem', color: '#6c757d', marginBottom: '0.25rem', textAlign: 'center' }}>
                    Average Rating
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <div style={{ fontSize: '1.5rem', fontWeight: '700', color: '#110a06' }}>
                      {teacherStats.averageRating.toFixed(1)}
                    </div>
                    <i className="bi bi-star-fill" style={{ color: '#ffc107', fontSize: '1.25rem' }}></i>
                  </div>
                </div>
              </div>
              
              {/* Edit Profile Button - Only for teachers viewing their own profile */}
              {isOwnProfile && (
                <Link
                  to="/training/onboarding"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '12px 20px',
                    backgroundColor: '#c85716',
                    color: '#ffffff',
                    borderRadius: '8px',
                    textDecoration: 'none',
                    fontSize: '0.95rem',
                    fontWeight: '500',
                    marginTop: '1rem',
                    transition: 'background-color 0.2s',
                    border: 'none',
                    cursor: 'pointer',
                    width: '100%'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#a0450f'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#c85716'
                  }}
                >
                  <i className="bi bi-pencil-square"></i>
                  Edit Profile
                </Link>
              )}
            </div>
          </div>

          {/* Right Content Area */}
          <div className="col-lg-8">
            {/* Navigation Tabs */}
            <div style={{
              backgroundColor: '#ffffff',
              padding: '0',
              borderRadius: '12px 12px 0 0',
              border: '1px solid #e9ecef',
              borderBottom: 'none',
              display: 'flex',
              gap: '0'
            }}>
              <button
                onClick={() => setActiveTab('about')}
                style={{
                  padding: '1rem 1.5rem',
                  backgroundColor: 'transparent',
                  border: 'none',
                  borderBottom: activeTab === 'about' ? '3px solid #c85716' : '3px solid transparent',
                  color: activeTab === 'about' ? '#c85716' : '#6c757d',
                  fontWeight: activeTab === 'about' ? '600' : '500',
                  cursor: 'pointer',
                  fontSize: '0.95rem',
                  transition: 'all 0.2s'
                }}
              >
                About
              </button>
              <button
                onClick={() => setActiveTab('courses')}
                style={{
                  padding: '1rem 1.5rem',
                  backgroundColor: 'transparent',
                  border: 'none',
                  borderBottom: activeTab === 'courses' ? '3px solid #c85716' : '3px solid transparent',
                  color: activeTab === 'courses' ? '#c85716' : '#6c757d',
                  fontWeight: activeTab === 'courses' ? '600' : '500',
                  cursor: 'pointer',
                  fontSize: '0.95rem',
                  transition: 'all 0.2s'
                }}
              >
                Courses ({teacherCourses.length})
              </button>
              <button
                onClick={() => setActiveTab('education')}
                style={{
                  padding: '1rem 1.5rem',
                  backgroundColor: 'transparent',
                  border: 'none',
                  borderBottom: activeTab === 'education' ? '3px solid #c85716' : '3px solid transparent',
                  color: activeTab === 'education' ? '#c85716' : '#6c757d',
                  fontWeight: activeTab === 'education' ? '600' : '500',
                  cursor: 'pointer',
                  fontSize: '0.95rem',
                  transition: 'all 0.2s'
                }}
              >
                Education
              </button>
              <button
                onClick={() => setActiveTab('experience')}
                style={{
                  padding: '1rem 1.5rem',
                  backgroundColor: 'transparent',
                  border: 'none',
                  borderBottom: activeTab === 'experience' ? '3px solid #c85716' : '3px solid transparent',
                  color: activeTab === 'experience' ? '#c85716' : '#6c757d',
                  fontWeight: activeTab === 'experience' ? '600' : '500',
                  cursor: 'pointer',
                  fontSize: '0.95rem',
                  transition: 'all 0.2s'
                }}
              >
                Experience
              </button>
              <button
                onClick={() => setActiveTab('reviews')}
                style={{
                  padding: '1rem 1.5rem',
                  backgroundColor: 'transparent',
                  border: 'none',
                  borderBottom: activeTab === 'reviews' ? '3px solid #c85716' : '3px solid transparent',
                  color: activeTab === 'reviews' ? '#c85716' : '#6c757d',
                  fontWeight: activeTab === 'reviews' ? '600' : '500',
                  cursor: 'pointer',
                  fontSize: '0.95rem',
                  transition: 'all 0.2s'
                }}
              >
                Reviews ({reviews.length})
              </button>
            </div>

            {/* Tab Content */}
            <div style={{
              backgroundColor: '#ffffff',
              padding: '2rem',
              borderRadius: '0 0 12px 12px',
              border: '1px solid #e9ecef',
              minHeight: '400px'
            }}>
              {/* About Tab */}
              {activeTab === 'about' && (
                <>
                  <h3 style={{
                    fontSize: '1.5rem',
                    fontWeight: '700',
                    color: '#110a06',
                    marginBottom: '1.5rem'
                  }}>
                    About {profileData.fullName?.split(' ')[0] || 'this instructor'}
                  </h3>
                  
                  {profileData.aboutMe ? (
                    <div style={{ marginBottom: '2rem' }}>
                      {profileData.aboutMe.split('\n').map((paragraph, index) => (
                        <p key={index} style={{
                          fontSize: '1rem',
                          color: '#1a1715',
                          lineHeight: '1.8',
                          marginBottom: '1rem'
                        }}>
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p style={{
                      fontSize: '1rem',
                      color: '#6c757d',
                      fontStyle: 'italic',
                      marginBottom: '2rem'
                    }}>
                      No biography available.
                    </p>
                  )}

                  {/* Areas of Expertise */}
                  {areasOfExpertise.length > 0 && (
                    <div>
                      <h4 style={{
                        fontSize: '1.2rem',
                        fontWeight: '600',
                        color: '#110a06',
                        marginBottom: '1rem'
                      }}>
                        Areas of Expertise
                      </h4>
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.75rem'
                      }}>
                        {areasOfExpertise.map((area, index) => (
                          <span
                            key={index}
                            style={{
                              padding: '8px 16px',
                              backgroundColor: '#f8f9fa',
                              color: '#110a06',
                              borderRadius: '20px',
                              fontSize: '0.9rem',
                              border: '1px solid #e9ecef',
                              fontWeight: '500'
                            }}
                          >
                            {area}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Courses Tab */}
              {activeTab === 'courses' && (
                <>
                  <h3 style={{
                    fontSize: '1.5rem',
                    fontWeight: '700',
                    color: '#110a06',
                    marginBottom: '1.5rem'
                  }}>
                    Courses ({teacherCourses.length})
                  </h3>
                  
                  {teacherCourses.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {teacherCourses.map((course) => (
                        <Link
                          key={course.id}
                          to={`/training/course/${course.id}`}
                          style={{
                            display: 'flex',
                            gap: '1rem',
                            padding: '1.5rem',
                            backgroundColor: '#f8f9fa',
                            borderRadius: '8px',
                            border: '1px solid #e9ecef',
                            textDecoration: 'none',
                            color: 'inherit',
                            transition: 'all 0.2s'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#ffffff'
                            e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = '#f8f9fa'
                            e.currentTarget.style.boxShadow = 'none'
                          }}
                        >
                          <img
                            src={course.image}
                            alt={course.title}
                            style={{
                              width: '120px',
                              height: '80px',
                              objectFit: 'cover',
                              borderRadius: '6px'
                            }}
                          />
                          <div style={{ flex: 1 }}>
                            <h4 style={{
                              fontSize: '1.1rem',
                              fontWeight: '600',
                              color: '#110a06',
                              marginBottom: '0.5rem'
                            }}>
                              {course.title}
                            </h4>
                            <p style={{
                              fontSize: '0.9rem',
                              color: '#6c757d',
                              marginBottom: '0.5rem',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden'
                            }}>
                              {course.description}
                            </p>
                            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.85rem', color: '#6c757d' }}>
                              <span><i className="bi bi-people" style={{ marginRight: '0.25rem' }}></i>{course.level}</span>
                              <span><i className="bi bi-clock" style={{ marginRight: '0.25rem' }}></i>{course.totalDuration}</span>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#6c757d' }}>
                      <i className="bi bi-book" style={{ fontSize: '3rem', marginBottom: '1rem', display: 'block', color: '#dee2e6' }}></i>
                      <p>No courses published yet.</p>
                    </div>
                  )}
                </>
              )}

              {/* Education Tab */}
              {activeTab === 'education' && (
                <>
                  <h3 style={{
                    fontSize: '1.5rem',
                    fontWeight: '700',
                    color: '#110a06',
                    marginBottom: '1.5rem'
                  }}>
                    Education
                  </h3>
                  
                  {profileData.education && profileData.education.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                      {profileData.education.map((edu, index) => (
                        <div
                          key={edu.id || `edu-${index}`}
                          style={{
                            padding: '1.5rem',
                            backgroundColor: '#f8f9fa',
                            borderRadius: '8px',
                            border: '1px solid #e9ecef'
                          }}
                        >
                          {edu.degree && (
                            <h4 style={{
                              fontSize: '1.2rem',
                              fontWeight: '600',
                              color: '#110a06',
                              marginBottom: '0.5rem'
                            }}>
                              {edu.degree}
                            </h4>
                          )}
                          {edu.fieldOfStudy && (
                            <p style={{
                              fontSize: '1rem',
                              color: '#6c757d',
                              marginBottom: '0.5rem'
                            }}>
                              {edu.fieldOfStudy}
                            </p>
                          )}
                          {edu.institution && (
                            <p style={{
                              fontSize: '1rem',
                              fontWeight: '500',
                              color: '#110a06',
                              marginBottom: '0.5rem'
                            }}>
                              {edu.institution}
                            </p>
                          )}
                          {(edu.startDate || edu.endDate) && (
                            <p style={{
                              fontSize: '0.9rem',
                              color: '#6c757d',
                              margin: 0
                            }}>
                              {formatDateRange(edu.startDate, edu.endDate, edu.currentlyStudying)}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#6c757d' }}>
                      <i className="bi bi-mortarboard" style={{ fontSize: '3rem', marginBottom: '1rem', display: 'block', color: '#dee2e6' }}></i>
                      <p>No education information available.</p>
                    </div>
                  )}
                </>
              )}

              {/* Experience Tab */}
              {activeTab === 'experience' && (
                <>
                  <h3 style={{
                    fontSize: '1.5rem',
                    fontWeight: '700',
                    color: '#110a06',
                    marginBottom: '1.5rem'
                  }}>
                    Professional Experience
                  </h3>
                  
                  {profileData.experience && profileData.experience.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                      {profileData.experience.map((exp) => (
                        <div
                          key={exp.id}
                          style={{
                            padding: '1.5rem',
                            backgroundColor: '#f8f9fa',
                            borderRadius: '8px',
                            border: '1px solid #e9ecef'
                          }}
                        >
                          <h4 style={{
                            fontSize: '1.2rem',
                            fontWeight: '600',
                            color: '#110a06',
                            marginBottom: '0.5rem'
                          }}>
                            {exp.position}
                          </h4>
                          <p style={{
                            fontSize: '1rem',
                            fontWeight: '500',
                            color: '#110a06',
                            marginBottom: '0.5rem'
                          }}>
                            {exp.company}
                          </p>
                          <p style={{
                            fontSize: '0.9rem',
                            color: '#6c757d',
                            marginBottom: exp.description ? '0.75rem' : '0'
                          }}>
                            {formatDateRange(exp.startDate, exp.endDate, exp.currentlyWorking)}
                          </p>
                          {exp.description && (
                            <p style={{
                              fontSize: '0.95rem',
                              color: '#1a1715',
                              lineHeight: '1.6',
                              margin: 0,
                              whiteSpace: 'pre-wrap'
                            }}>
                              {exp.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#6c757d' }}>
                      <i className="bi bi-briefcase" style={{ fontSize: '3rem', marginBottom: '1rem', display: 'block', color: '#dee2e6' }}></i>
                      <p>No experience information available.</p>
                    </div>
                  )}
                </>
              )}

              {/* Reviews Tab */}
              {activeTab === 'reviews' && (
                <>
                  <h3 style={{
                    fontSize: '1.5rem',
                    fontWeight: '700',
                    color: '#110a06',
                    marginBottom: '1.5rem'
                  }}>
                    Reviews ({reviews.length})
                  </h3>
                  
                  {/* Review Form - Only visible to students (not teachers viewing their own profile) */}
                  {authState.isAuthenticated && isStudentView && !isOwnProfile && !hasReviewed && (
                    <div style={{
                      padding: '1.5rem',
                      backgroundColor: canReview ? '#ffffff' : '#f8f9fa',
                      borderRadius: '8px',
                      border: `1px solid ${canReview ? '#e9ecef' : '#dee2e6'}`,
                      marginBottom: '2rem',
                      opacity: canReview ? 1 : 0.6
                    }}>
                      <h4 style={{
                        fontSize: '1.1rem',
                        fontWeight: '600',
                        color: '#110a06',
                        marginBottom: '1rem'
                      }}>
                        Write a Review
                      </h4>
                      
                      {!canReview && (
                        <div style={{
                          padding: '1rem',
                          backgroundColor: '#fff3cd',
                          borderRadius: '6px',
                          marginBottom: '1rem',
                          border: '1px solid #ffc107'
                        }}>
                          <p style={{
                            fontSize: '0.9rem',
                            color: '#856404',
                            margin: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem'
                          }}>
                            <i className="bi bi-info-circle"></i>
                            You can only review this instructor after completing a course (100% progress) taught by them.
                          </p>
                        </div>
                      )}
                      
                      {/* Rating Selection */}
                      <div style={{ marginBottom: '1rem' }}>
                        <label style={{
                          display: 'block',
                          fontSize: '0.9rem',
                          fontWeight: '500',
                          color: '#110a06',
                          marginBottom: '0.5rem'
                        }}>
                          Rating
                        </label>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          {[1, 2, 3, 4, 5].map((rating) => (
                            <button
                              key={rating}
                              onClick={() => canReview && setReviewRating(rating)}
                              disabled={!canReview}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                cursor: canReview ? 'pointer' : 'not-allowed',
                                padding: '0',
                                fontSize: '1.5rem',
                                color: reviewRating >= rating ? '#ffc107' : '#dee2e6',
                                transition: 'color 0.2s'
                              }}
                              onMouseEnter={(e) => {
                                if (canReview) {
                                  e.currentTarget.style.color = '#ffc107'
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (canReview) {
                                  e.currentTarget.style.color = reviewRating >= rating ? '#ffc107' : '#dee2e6'
                                }
                              }}
                            >
                              <i className="bi bi-star-fill"></i>
                            </button>
                          ))}
                        </div>
                      </div>
                      
                      {/* Review Text */}
                      <div style={{ marginBottom: '1rem' }}>
                        <label style={{
                          display: 'block',
                          fontSize: '0.9rem',
                          fontWeight: '500',
                          color: '#110a06',
                          marginBottom: '0.5rem'
                        }}>
                          Your Review
                        </label>
                        <textarea
                          value={reviewText}
                          onChange={(e) => canReview && setReviewText(e.target.value)}
                          disabled={!canReview}
                          placeholder={canReview ? "Share your experience with this instructor..." : "Complete a course to leave a review"}
                          rows="4"
                          style={{
                            width: '100%',
                            padding: '12px',
                            border: '1px solid #dee2e6',
                            borderRadius: '6px',
                            fontSize: '0.95rem',
                            fontFamily: 'inherit',
                            resize: 'vertical',
                            backgroundColor: canReview ? '#ffffff' : '#f8f9fa',
                            color: canReview ? '#110a06' : '#6c757d',
                            cursor: canReview ? 'text' : 'not-allowed'
                          }}
                        />
                      </div>
                      
                      {/* Submit Button */}
                      <button
                        onClick={() => {
                          if (canReview && reviewRating > 0 && reviewText.trim() && !hasReviewed) {
                            const currentUser = getCurrentUser()
                            const profileId = id || (currentUser?.id || '1')
                            
                            const result = addTeacherReview(profileId, {
                              studentId: currentUser.id,
                              studentName: currentUser.name || 'Student',
                              rating: reviewRating,
                              text: reviewText.trim()
                            })
                            
                            if (result.success) {
                              // Reload reviews and update stats
                              const teacherReviews = getTeacherReviews(profileId)
                              setReviews(teacherReviews)
                              
                              const avgRating = getTeacherAverageRating(profileId)
                              setTeacherStats(prev => ({
                                ...prev,
                                averageRating: avgRating
                              }))
                              
                              setHasReviewed(true)
                              setReviewRating(0)
                              setReviewText('')
                              
                              // Dispatch event to update review count in tab
                              window.dispatchEvent(new Event('reviewsUpdated'))
                            } else {
                              alert('Failed to submit review. Please try again.')
                            }
                          }
                        }}
                        disabled={!canReview || reviewRating === 0 || !reviewText.trim() || hasReviewed}
                        style={{
                          padding: '10px 20px',
                          backgroundColor: (!canReview || reviewRating === 0 || !reviewText.trim()) ? '#e9ecef' : '#c85716',
                          color: (!canReview || reviewRating === 0 || !reviewText.trim()) ? '#6c757d' : '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: (!canReview || reviewRating === 0 || !reviewText.trim()) ? 'not-allowed' : 'pointer',
                          fontSize: '0.95rem',
                          fontWeight: '500',
                          transition: 'background-color 0.2s'
                        }}
                      >
                        Submit Review
                      </button>
                    </div>
                  )}
                  
                  {/* Already Reviewed Message */}
                  {hasReviewed && authState.isAuthenticated && isStudentView && !isOwnProfile && (
                    <div style={{
                      padding: '1rem',
                      backgroundColor: '#d4edda',
                      borderRadius: '6px',
                      marginBottom: '2rem',
                      border: '1px solid #c3e6cb'
                    }}>
                      <p style={{
                        fontSize: '0.9rem',
                        color: '#155724',
                        margin: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem'
                      }}>
                        <i className="bi bi-check-circle"></i>
                        You have already submitted a review for this instructor.
                      </p>
                    </div>
                  )}
                  
                  {/* Reviews List */}
                  {reviews.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                      {reviews.map((review) => (
                        <div
                          key={review.id}
                          style={{
                            padding: '1.5rem',
                            backgroundColor: '#f8f9fa',
                            borderRadius: '8px',
                            border: '1px solid #e9ecef'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                            <div>
                              <div style={{ fontSize: '1rem', fontWeight: '600', color: '#110a06', marginBottom: '0.25rem' }}>
                                {review.studentName || 'Anonymous Student'}
                              </div>
                              <div style={{ fontSize: '0.85rem', color: '#6c757d' }}>
                                {formatDate(review.createdAt)}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                              {[1, 2, 3, 4, 5].map((star) => (
                                <i
                                  key={star}
                                  className={`bi ${star <= review.rating ? 'bi-star-fill' : 'bi-star'}`}
                                  style={{
                                    color: star <= review.rating ? '#ffc107' : '#dee2e6',
                                    fontSize: '1.1rem'
                                  }}
                                ></i>
                              ))}
                            </div>
                          </div>
                          <p style={{
                            fontSize: '0.95rem',
                            color: '#1a1715',
                            lineHeight: '1.6',
                            margin: 0,
                            whiteSpace: 'pre-wrap'
                          }}>
                            {review.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#6c757d' }}>
                      <i className="bi bi-star" style={{ fontSize: '3rem', marginBottom: '1rem', display: 'block', color: '#dee2e6' }}></i>
                      <p>No reviews yet. {authState.isAuthenticated && isStudentView && !hasReviewed ? 'Be the first to review this instructor!' : 'Login to leave a review.'}</p>
                    </div>
                  )}
                </>
              )}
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

export default TeacherProfile
