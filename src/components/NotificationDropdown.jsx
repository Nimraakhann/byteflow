import React, { useState, useEffect } from 'react'
import { getCurrentUser } from '../utils/auth'
import { getNotifications, getUnreadNotificationCount, markNotificationAsRead, markAllNotificationsAsRead, deleteNotification, NOTIFICATION_TYPES } from '../utils/notifications'

function NotificationDropdown({ isOpen, onClose }) {
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [markingAllRead, setMarkingAllRead] = useState(false)

  const currentUser = getCurrentUser()
  const userId = currentUser?.id

  // Load notifications
  const loadNotifications = () => {
    if (!userId) return
    
    const allNotifications = getNotifications(userId, false)
    const unread = getUnreadNotificationCount(userId)
    setNotifications(allNotifications)
    setUnreadCount(unread)
  }

  useEffect(() => {
    if (!userId || !isOpen) return
    
    loadNotifications()

    // Listen for new notifications
    const handleNewNotification = (event) => {
      if (event.detail && String(event.detail.userId) === String(userId)) {
        loadNotifications()
      }
    }

    // Listen for notification reads
    const handleNotificationRead = () => {
      loadNotifications()
    }

    // Listen for storage changes (cross-tab updates)
    const handleStorageChange = (event) => {
      if (event.key === 'user_notifications' || event.key === null) {
        loadNotifications()
      }
    }

    window.addEventListener('newNotification', handleNewNotification)
    window.addEventListener('notificationRead', handleNotificationRead)
    window.addEventListener('allNotificationsRead', handleNotificationRead)
    window.addEventListener('storage', handleStorageChange)

    // Refresh notifications every 5 seconds when dropdown is open
    const interval = setInterval(loadNotifications, 5000)

    return () => {
      window.removeEventListener('newNotification', handleNewNotification)
      window.removeEventListener('notificationRead', handleNotificationRead)
      window.removeEventListener('allNotificationsRead', handleNotificationRead)
      window.removeEventListener('storage', handleStorageChange)
      clearInterval(interval)
    }
  }, [userId, isOpen])

  const handleMarkAsRead = (notificationId) => {
    markNotificationAsRead(notificationId)
    loadNotifications()
  }

  const handleMarkAllAsRead = () => {
    if (markingAllRead || !userId) return
    
    setMarkingAllRead(true)
    markAllNotificationsAsRead(userId)
    loadNotifications()
    setTimeout(() => setMarkingAllRead(false), 500)
  }

  const handleDelete = (notificationId, e) => {
    e.stopPropagation()
    deleteNotification(notificationId)
    loadNotifications()
  }

  const formatTime = (dateString) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now - date
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    
    return date.toLocaleDateString()
  }

  const getNotificationIcon = (type) => {
    const typeConfig = NOTIFICATION_TYPES[type] || { icon: 'bi-bell-fill', color: '#6c757d', bgColor: '#f8f9fa' }
    return typeConfig
  }

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 1040,
          backgroundColor: 'rgba(0,0,0,0.1)'
        }}
        onClick={onClose}
      />
      
      {/* Dropdown */}
      <div
        style={{
          position: 'absolute',
          top: '100%',
          right: 0,
          marginTop: '0.5rem',
          width: '400px',
          maxWidth: '90vw',
          maxHeight: '600px',
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
          zIndex: 1050,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderBottom: '1px solid #e9ecef',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#f8f9fa'
          }}
        >
          <h6 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: '#110a06' }}>
            Notifications
            {unreadCount > 0 && (
              <span style={{
                marginLeft: '0.5rem',
                padding: '2px 8px',
                backgroundColor: '#dc3545',
                color: '#ffffff',
                borderRadius: '12px',
                fontSize: '0.75rem',
                fontWeight: '600'
              }}>
                {unreadCount}
              </span>
            )}
          </h6>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              disabled={markingAllRead}
              style={{
                padding: '4px 12px',
                backgroundColor: 'transparent',
                border: '1px solid #dee2e6',
                borderRadius: '4px',
                fontSize: '0.85rem',
                color: '#6c757d',
                cursor: markingAllRead ? 'not-allowed' : 'pointer',
                fontWeight: '500'
              }}
            >
              Mark all read
            </button>
          )}
        </div>

        {/* Notifications List */}
        <div style={{ flex: 1, overflowY: 'auto', maxHeight: '500px' }}>
          {notifications.length === 0 ? (
            <div style={{ padding: '3rem 2rem', textAlign: 'center', color: '#6c757d' }}>
              <i className="bi bi-bell-slash" style={{ fontSize: '2.5rem', marginBottom: '0.5rem', display: 'block', opacity: 0.5 }}></i>
              <p style={{ margin: 0, fontSize: '0.9rem' }}>No notifications</p>
            </div>
          ) : (
            notifications.map((notification) => {
              const typeConfig = getNotificationIcon(notification.type)
              const isUnread = !notification.read
              
              return (
                <div
                  key={notification.id}
                  onClick={() => {
                    if (isUnread) {
                      handleMarkAsRead(notification.id)
                    }
                  }}
                  style={{
                    padding: '1rem 1.5rem',
                    borderBottom: '1px solid #f0f0f0',
                    backgroundColor: isUnread ? '#f8f9fa' : '#ffffff',
                    cursor: 'pointer',
                    transition: 'background-color 0.2s',
                    position: 'relative'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#f0f0f0'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = isUnread ? '#f8f9fa' : '#ffffff'
                  }}
                >
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                    {/* Icon */}
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        backgroundColor: typeConfig.bgColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <i
                        className={`bi ${typeConfig.icon}`}
                        style={{ fontSize: '1.2rem', color: typeConfig.color }}
                      ></i>
                    </div>
                    
                    {/* Content */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <div style={{ flex: 1 }}>
                          <h6 style={{ margin: 0, marginBottom: '0.25rem', fontSize: '0.95rem', fontWeight: isUnread ? '600' : '500', color: '#110a06' }}>
                            {notification.title}
                          </h6>
                          <p style={{ margin: 0, fontSize: '0.85rem', color: '#6c757d', lineHeight: '1.4' }}>
                            {notification.message}
                          </p>
                          {notification.data?.date && notification.data?.time && (
                            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: '#856404' }}>
                              <i className="bi bi-calendar-event" style={{ marginRight: '0.25rem' }}></i>
                              {notification.data.date} at {notification.data.time}
                            </p>
                          )}
                          {notification.type === 'zoom_link' && notification.data?.zoomLink && (
                            <a
                              href={notification.data.zoomLink.startsWith('http') ? notification.data.zoomLink : `https://${notification.data.zoomLink}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                if (isUnread) {
                                  handleMarkAsRead(notification.id)
                                }
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                padding: '6px 12px',
                                backgroundColor: '#c85716',
                                color: '#ffffff',
                                borderRadius: '6px',
                                textDecoration: 'none',
                                fontWeight: '500',
                                fontSize: '0.85rem',
                                marginTop: '0.5rem',
                                transition: 'background-color 0.2s'
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#a0450f'
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = '#c85716'
                              }}
                            >
                              <i className="bi bi-camera-video"></i>
                              Join Zoom Meeting
                            </a>
                          )}
                        </div>
                        {isUnread && (
                          <div
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              backgroundColor: '#0d6efd',
                              flexShrink: 0,
                              marginTop: '4px'
                            }}
                          ></div>
                        )}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                        <span style={{ fontSize: '0.75rem', color: '#adb5bd' }}>
                          {formatTime(notification.createdAt)}
                        </span>
                        <button
                          onClick={(e) => handleDelete(notification.id, e)}
                          style={{
                            padding: '2px 6px',
                            backgroundColor: 'transparent',
                            border: 'none',
                            borderRadius: '4px',
                            fontSize: '0.85rem',
                            color: '#adb5bd',
                            cursor: 'pointer',
                            opacity: 0.7
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.color = '#dc3545'
                            e.currentTarget.style.opacity = 1
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.color = '#adb5bd'
                            e.currentTarget.style.opacity = 0.7
                          }}
                          title="Delete notification"
                        >
                          <i className="bi bi-x"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </>
  )
}

export default NotificationDropdown

