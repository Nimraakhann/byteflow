import React, { useState, useEffect } from 'react'
import { getAllPaymentScreenshots, updatePaymentScreenshotStatus } from '../../utils/paymentScreenshot'
import { verifyEnrollment } from '../../utils/courseEnrollment'
import { isAuthenticated, isPaymentAdmin, getCurrentUser } from '../../utils/auth'
import { useNavigate } from 'react-router-dom'

function PaymentManagement() {
  const navigate = useNavigate()
  const [screenshots, setScreenshots] = useState([])
  const [selectedScreenshot, setSelectedScreenshot] = useState(null)
  const [filter, setFilter] = useState('all') // 'all', 'pending', 'confirmed'

  // Authentication check
  useEffect(() => {
    if (!isAuthenticated() || !isPaymentAdmin()) {
      navigate('/training/admin-auth')
      return
    }
  }, [navigate])

  // Load payment screenshots
  useEffect(() => {
    loadScreenshots()
    
    // Refresh every 5 seconds to get new submissions
    const interval = setInterval(loadScreenshots, 5000)
    return () => clearInterval(interval)
  }, [filter])

  const loadScreenshots = () => {
    try {
      let allScreenshots = getAllPaymentScreenshots()
      
      // Sort by submitted date (newest first)
      allScreenshots.sort((a, b) => {
        const dateA = new Date(a.submittedAt || 0)
        const dateB = new Date(b.submittedAt || 0)
        return dateB - dateA
      })
      
      // Apply filter
      if (filter === 'pending') {
        allScreenshots = allScreenshots.filter(s => s.status === 'pending')
      } else if (filter === 'confirmed') {
        allScreenshots = allScreenshots.filter(s => s.status === 'confirmed')
      }
      
      setScreenshots(allScreenshots)
    } catch (error) {
      console.error('Error loading payment screenshots:', error)
      setScreenshots([])
    }
  }

  const handleStatusChange = async (screenshotId, newStatus) => {
    try {
      const result = updatePaymentScreenshotStatus(screenshotId, newStatus)
      
      if (result.success) {
        // If confirmed, activate the enrollment
        if (newStatus === 'confirmed') {
          const screenshot = screenshots.find(s => s.id === screenshotId)
          if (screenshot) {
            console.log('Confirming payment for screenshot:', screenshot)
            // Pass both courseId and studentId to ensure we find the correct enrollment
            // Keep courseId as-is (verifyEnrollment handles type conversion internally)
            const courseId = screenshot.courseId
            console.log('Verifying enrollment with:', { courseId, studentId: screenshot.studentId, courseIdType: typeof courseId })
            const verifyResult = verifyEnrollment(courseId, screenshot.studentId)
            if (verifyResult.success) {
              console.log('Enrollment activated successfully for course:', courseId, 'student:', screenshot.studentId)
              
              // Dispatch a custom event to notify all tabs/windows about the enrollment verification
              // This will trigger updates in student dashboards in the same tab
              // For cross-tab updates, the browser's native storage event will fire automatically
              window.dispatchEvent(new CustomEvent('enrollmentVerified', {
                detail: { 
                  courseId: courseId, 
                  studentId: screenshot.studentId, 
                  verified: true 
                }
              }))
              
              alert('Payment confirmed and enrollment activated!')
            } else {
              console.error('Failed to activate enrollment:', verifyResult.message)
              alert('Payment confirmed, but failed to activate enrollment: ' + verifyResult.message)
            }
          } else {
            console.error('Screenshot not found:', screenshotId)
          }
        }
        
        // Reload screenshots
        loadScreenshots()
        
        // Close modal if open
        if (selectedScreenshot && selectedScreenshot.id === screenshotId) {
          setSelectedScreenshot(null)
        }
      } else {
        alert('Failed to update status: ' + (result.message || 'Unknown error'))
      }
    } catch (error) {
      console.error('Error updating status:', error)
      alert('An error occurred while updating the status')
    }
  }

  const getStatusBadge = (status) => {
    if (status === 'confirmed') {
      return (
        <span style={{
          padding: '4px 12px',
          borderRadius: '12px',
          fontSize: '0.85rem',
          fontWeight: '600',
          backgroundColor: '#d1e7dd',
          color: '#198754'
        }}>
          Confirmed
        </span>
      )
    }

    if (status === 'rejected') {
      return (
        <span style={{
          padding: '4px 12px',
          borderRadius: '12px',
          fontSize: '0.85rem',
          fontWeight: '600',
          backgroundColor: '#f8d7da',
          color: '#842029'
        }}>
          Rejected
        </span>
      )
    }

    return (
      <span style={{
        padding: '4px 12px',
        borderRadius: '12px',
        fontSize: '0.85rem',
        fontWeight: '600',
        backgroundColor: '#fff3cd',
        color: '#856404'
      }}>
        Pending
      </span>
    )
  }

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A'
    try {
      const date = new Date(dateString)
      return date.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch (error) {
      return dateString
    }
  }

  return (
    <div style={{ backgroundColor: '#f8f9fa', minHeight: '100vh', paddingTop: '150px', paddingBottom: '3rem' }}>
      <div className="container" style={{ maxWidth: '1400px' }}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: '700', color: '#110a06', marginBottom: '0.5rem' }}>
            Payment Management
          </h1>
          <p style={{ fontSize: '1.1rem', color: '#6c757d', marginBottom: '1.5rem' }}>
            Review and verify bank transfer payment screenshots submitted by students.
          </p>
        </div>

        {/* Filter Tabs */}
        <div style={{
          display: 'flex',
          gap: '1rem',
          marginBottom: '2rem',
          borderBottom: '2px solid #e9ecef'
        }}>
          <button
            onClick={() => setFilter('all')}
            style={{
              padding: '0.75rem 1.5rem',
              border: 'none',
              borderBottom: filter === 'all' ? '3px solid #c85716' : '3px solid transparent',
              backgroundColor: 'transparent',
              color: filter === 'all' ? '#c85716' : '#6c757d',
              fontWeight: filter === 'all' ? '600' : '400',
              cursor: 'pointer',
              fontSize: '1rem',
              transition: 'all 0.2s'
            }}
          >
            All ({getAllPaymentScreenshots().length})
          </button>
          <button
            onClick={() => setFilter('pending')}
            style={{
              padding: '0.75rem 1.5rem',
              border: 'none',
              borderBottom: filter === 'pending' ? '3px solid #c85716' : '3px solid transparent',
              backgroundColor: 'transparent',
              color: filter === 'pending' ? '#c85716' : '#6c757d',
              fontWeight: filter === 'pending' ? '600' : '400',
              cursor: 'pointer',
              fontSize: '1rem',
              transition: 'all 0.2s'
            }}
          >
            Pending ({getAllPaymentScreenshots().filter(s => s.status === 'pending').length})
          </button>
          <button
            onClick={() => setFilter('confirmed')}
            style={{
              padding: '0.75rem 1.5rem',
              border: 'none',
              borderBottom: filter === 'confirmed' ? '3px solid #c85716' : '3px solid transparent',
              backgroundColor: 'transparent',
              color: filter === 'confirmed' ? '#c85716' : '#6c757d',
              fontWeight: filter === 'confirmed' ? '600' : '400',
              cursor: 'pointer',
              fontSize: '1rem',
              transition: 'all 0.2s'
            }}
          >
            Confirmed ({getAllPaymentScreenshots().filter(s => s.status === 'confirmed').length})
          </button>
        </div>

        {/* Payment Screenshots Table */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          border: '1px solid #e9ecef',
          overflow: 'hidden'
        }}>
          {screenshots.length === 0 ? (
            <div style={{
              padding: '3rem',
              textAlign: 'center',
              color: '#6c757d'
            }}>
              <i className="bi bi-inbox" style={{ fontSize: '3rem', marginBottom: '1rem', display: 'block', color: '#dee2e6' }}></i>
              <p style={{ fontSize: '1.1rem', margin: 0 }}>
                {filter === 'all' 
                  ? 'No payment screenshots submitted yet' 
                  : filter === 'pending'
                  ? 'No pending payments'
                  : 'No confirmed payments'}
              </p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8f9fa', borderBottom: '2px solid #e9ecef' }}>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Student Name
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Course
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Amount
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Bank
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Transaction ID
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Screenshot
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Status
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Submitted
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'center', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {screenshots.map((screenshot) => (
                  <tr
                    key={screenshot.id}
                    style={{
                      borderBottom: '1px solid #e9ecef',
                      transition: 'background-color 0.2s'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#f8f9fa'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#ffffff'
                    }}
                  >
                    <td style={{ padding: '1rem', fontSize: '0.95rem', color: '#110a06', fontWeight: '500' }}>
                      {screenshot.studentName || 'Unknown'}
                    </td>
                    <td style={{ padding: '1rem', fontSize: '0.95rem', color: '#6c757d' }}>
                      {screenshot.courseTitle || 'Unknown Course'}
                    </td>
                    <td style={{ padding: '1rem', fontSize: '0.95rem', color: '#110a06', fontWeight: '500' }}>
                      PKR {screenshot.amountPaid?.toLocaleString() || '0'}
                    </td>
                    <td style={{ padding: '1rem', fontSize: '0.9rem', color: '#6c757d' }}>
                      {screenshot.bankName || '—'}
                    </td>
                    <td style={{ padding: '1rem', fontSize: '0.9rem', color: '#6c757d', fontWeight: '500' }}>
                      {screenshot.transactionId || '—'}
                    </td>
                    <td style={{ padding: '1rem' }}>
                      <button
                        onClick={() => setSelectedScreenshot(screenshot)}
                        style={{
                          padding: '8px 16px',
                          backgroundColor: '#c85716',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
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
                        <i className="bi bi-image" style={{ marginRight: '0.5rem' }}></i>
                        View Screenshot
                      </button>
                    </td>
                    <td style={{ padding: '1rem' }}>
                      {getStatusBadge(screenshot.status)}
                    </td>
                    <td style={{ padding: '1rem', fontSize: '0.9rem', color: '#6c757d' }}>
                      {formatDate(screenshot.submittedAt)}
                    </td>
                    <td style={{ padding: '1rem', textAlign: 'center' }}>
                      {screenshot.status === 'pending' ? (
                        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                          {['confirmed', 'rejected'].map((targetStatus) => {
                            const isConfirm = targetStatus === 'confirmed'
                            return (
                              <button
                                key={targetStatus}
                                onClick={() => handleStatusChange(screenshot.id, targetStatus)}
                                style={{
                                  minWidth: '130px',
                                  padding: '10px 20px',
                                  backgroundColor: isConfirm ? '#198754' : '#dc3545',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  fontSize: '0.9rem',
                                  fontWeight: '500',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '0.4rem',
                                  transition: 'background-color 0.2s'
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = isConfirm ? '#157347' : '#b02a37'
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = isConfirm ? '#198754' : '#dc3545'
                                }}
                              >
                                <i className={`bi ${isConfirm ? 'bi-check-circle' : 'bi-x-circle'}`}></i>
                                {isConfirm ? 'Confirm' : 'Disapprove'}
                              </button>
                            )
                          })}
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.9rem', color: '#6c757d' }}>
                          {screenshot.status === 'rejected' ? 'Marked as rejected' : 'Verified'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Screenshot Modal */}
        {selectedScreenshot && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 2000,
              padding: '2rem'
            }}
            onClick={() => setSelectedScreenshot(null)}
          >
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '12px',
                padding: '2rem',
                maxWidth: '90vw',
                maxHeight: '90vh',
                overflow: 'auto',
                position: 'relative'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Button */}
              <button
                onClick={() => setSelectedScreenshot(null)}
                style={{
                  position: 'absolute',
                  top: '1rem',
                  right: '1rem',
                  background: 'transparent',
                  border: 'none',
                  fontSize: '1.5rem',
                  color: '#6c757d',
                  cursor: 'pointer',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  transition: 'background-color 0.2s'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#f8f9fa'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent'
                }}
              >
                <i className="bi bi-x"></i>
              </button>

              {/* Screenshot Info */}
              <div style={{ marginBottom: '1.5rem' }}>
                <h3 style={{ fontSize: '1.5rem', fontWeight: '600', color: '#110a06', marginBottom: '0.5rem' }}>
                  Payment Screenshot
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.95rem', color: '#6c757d' }}>
                  <p style={{ margin: 0 }}>
                    <strong>Student:</strong> {selectedScreenshot.studentName}
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Course:</strong> {selectedScreenshot.courseTitle}
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Amount:</strong> PKR {selectedScreenshot.amountPaid?.toLocaleString() || '0'}
                  </p>
                  <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <strong>Status:</strong> {getStatusBadge(selectedScreenshot.status)}
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Bank:</strong> {selectedScreenshot.bankName || '—'}
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Transaction ID:</strong> {selectedScreenshot.transactionId || '—'}
                  </p>
                </div>
              </div>

              {/* Screenshot Image */}
              <div style={{
                border: '1px solid #e9ecef',
                borderRadius: '8px',
                overflow: 'hidden',
                marginBottom: '1.5rem'
              }}>
                <img
                  src={selectedScreenshot.screenshotUrl}
                  alt="Payment screenshot"
                  style={{
                    width: '100%',
                    height: 'auto',
                    display: 'block'
                  }}
                />
              </div>

              {/* Action Buttons */}
              {selectedScreenshot.status === 'pending' && (
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  {['confirmed', 'rejected'].map((targetStatus) => {
                    const isConfirm = targetStatus === 'confirmed'
                    return (
                      <button
                        key={targetStatus}
                        onClick={() => {
                          handleStatusChange(selectedScreenshot.id, targetStatus)
                          setSelectedScreenshot(null)
                        }}
                        style={{
                          minWidth: '150px',
                          padding: '12px 28px',
                          backgroundColor: isConfirm ? '#198754' : '#dc3545',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontSize: '1rem',
                          fontWeight: '500',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.5rem',
                          transition: 'background-color 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = isConfirm ? '#157347' : '#b02a37'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = isConfirm ? '#198754' : '#dc3545'
                        }}
                      >
                        <i className={`bi ${isConfirm ? 'bi-check-circle' : 'bi-x-circle'}`}></i>
                        {isConfirm ? 'Confirm Payment' : 'Disapprove'}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default PaymentManagement


