import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { isAuthenticated, isGeneralAdmin, getCurrentUser } from '../../utils/auth'
import { getRegisteredUsers } from '../../utils/auth'

const USERS_STORAGE_KEY = 'registered_users'

function UserManagement() {
  const navigate = useNavigate()
  const [users, setUsers] = useState([])
  const [filter, setFilter] = useState('all') // 'all', 'student', 'teacher', 'banned'
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedUser, setSelectedUser] = useState(null)

  // Authentication check
  useEffect(() => {
    if (!isAuthenticated() || !isGeneralAdmin()) {
      navigate('/training/admin-auth')
      return
    }
  }, [navigate])

  // Load users
  useEffect(() => {
    loadUsers()
  }, [filter, searchQuery])

  const loadUsers = () => {
    try {
      let allUsers = getRegisteredUsers()
      
      // Apply filter
      if (filter === 'student') {
        allUsers = allUsers.filter(u => u.userType === 'student')
      } else if (filter === 'teacher') {
        allUsers = allUsers.filter(u => u.userType === 'teacher')
      } else if (filter === 'banned') {
        allUsers = allUsers.filter(u => u.banned === true)
      }
      
      // Apply search
      if (searchQuery) {
        const query = searchQuery.toLowerCase()
        allUsers = allUsers.filter(u => 
          u.name.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query)
        )
      }
      
      // Sort by name
      allUsers.sort((a, b) => a.name.localeCompare(b.name))
      
      setUsers(allUsers)
    } catch (error) {
      console.error('Error loading users:', error)
      setUsers([])
    }
  }

  const toggleBanUser = (userId) => {
    try {
      const allUsers = getRegisteredUsers()
      const user = allUsers.find(u => u.id === userId)
      
      if (!user) {
        alert('User not found')
        return
      }
      
      user.banned = !user.banned
      user.bannedAt = user.banned ? new Date().toISOString() : null
      user.bannedBy = user.banned ? getCurrentUser().id : null
      
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(allUsers))
      
      alert(user.banned ? 'User banned successfully' : 'User unbanned successfully')
      loadUsers()
      
      if (selectedUser && selectedUser.id === userId) {
        setSelectedUser({ ...selectedUser, banned: user.banned })
      }
    } catch (error) {
      console.error('Error toggling ban:', error)
      alert('Failed to update user status')
    }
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

  const getUserTypeBadge = (userType) => {
    if (userType === 'teacher') {
      return (
        <span style={{
          padding: '4px 10px',
          borderRadius: '12px',
          fontSize: '0.8rem',
          fontWeight: '600',
          backgroundColor: '#cfe2ff',
          color: '#084298'
        }}>
          Teacher
        </span>
      )
    } else {
      return (
        <span style={{
          padding: '4px 10px',
          borderRadius: '12px',
          fontSize: '0.8rem',
          fontWeight: '600',
          backgroundColor: '#d1e7dd',
          color: '#0f5132'
        }}>
          Student
        </span>
      )
    }
  }

  return (
    <div style={{ backgroundColor: '#f8f9fa', minHeight: '100vh', paddingTop: '150px', paddingBottom: '3rem' }}>
      <div className="container" style={{ maxWidth: '1400px' }}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: '700', color: '#110a06', marginBottom: '0.5rem' }}>
            User Management
          </h1>
          <p style={{ fontSize: '1.1rem', color: '#6c757d', marginBottom: '1.5rem' }}>
            Manage students and teachers, including banning/unbanning users.
          </p>
        </div>

        {/* Search and Filter */}
        <div style={{
          display: 'flex',
          gap: '1rem',
          marginBottom: '2rem',
          flexWrap: 'wrap',
          alignItems: 'center'
        }}>
          <div style={{ flex: 1, minWidth: '250px' }}>
            <input
              type="text"
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 16px',
                border: '1px solid #e9ecef',
                borderRadius: '6px',
                fontSize: '0.95rem'
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => setFilter('all')}
              style={{
                padding: '10px 20px',
                borderRadius: '6px',
                backgroundColor: filter === 'all' ? '#c85716' : '#ffffff',
                color: filter === 'all' ? '#ffffff' : '#110a06',
                fontWeight: filter === 'all' ? '600' : '400',
                cursor: 'pointer',
                fontSize: '0.9rem',
                border: filter === 'all' ? 'none' : '1px solid #e9ecef'
              }}
            >
              All ({getRegisteredUsers().length})
            </button>
            <button
              onClick={() => setFilter('student')}
              style={{
                padding: '10px 20px',
                borderRadius: '6px',
                backgroundColor: filter === 'student' ? '#198754' : '#ffffff',
                color: filter === 'student' ? '#ffffff' : '#110a06',
                fontWeight: filter === 'student' ? '600' : '400',
                cursor: 'pointer',
                fontSize: '0.9rem',
                border: filter === 'student' ? 'none' : '1px solid #e9ecef'
              }}
            >
              Students ({getRegisteredUsers().filter(u => u.userType === 'student').length})
            </button>
            <button
              onClick={() => setFilter('teacher')}
              style={{
                padding: '10px 20px',
                borderRadius: '6px',
                backgroundColor: filter === 'teacher' ? '#0d6efd' : '#ffffff',
                color: filter === 'teacher' ? '#ffffff' : '#110a06',
                fontWeight: filter === 'teacher' ? '600' : '400',
                cursor: 'pointer',
                fontSize: '0.9rem',
                border: filter === 'teacher' ? 'none' : '1px solid #e9ecef'
              }}
            >
              Teachers ({getRegisteredUsers().filter(u => u.userType === 'teacher').length})
            </button>
            <button
              onClick={() => setFilter('banned')}
              style={{
                padding: '10px 20px',
                borderRadius: '6px',
                backgroundColor: filter === 'banned' ? '#dc3545' : '#ffffff',
                color: filter === 'banned' ? '#ffffff' : '#110a06',
                fontWeight: filter === 'banned' ? '600' : '400',
                cursor: 'pointer',
                fontSize: '0.9rem',
                border: filter === 'banned' ? 'none' : '1px solid #e9ecef'
              }}
            >
              Banned ({getRegisteredUsers().filter(u => u.banned === true).length})
            </button>
          </div>
        </div>

        {/* Users Table */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          border: '1px solid #e9ecef',
          overflow: 'hidden'
        }}>
          {users.length === 0 ? (
            <div style={{
              padding: '3rem',
              textAlign: 'center',
              color: '#6c757d'
            }}>
              <i className="bi bi-inbox" style={{ fontSize: '3rem', marginBottom: '1rem', display: 'block', color: '#dee2e6' }}></i>
              <p style={{ fontSize: '1.1rem', margin: 0 }}>
                No users found
              </p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8f9fa', borderBottom: '2px solid #e9ecef' }}>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Name
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Email
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Type
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Status
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Registered
                  </th>
                  <th style={{ padding: '1rem', textAlign: 'center', fontSize: '0.9rem', fontWeight: '600', color: '#110a06' }}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr
                    key={user.id}
                    style={{
                      borderBottom: '1px solid #e9ecef',
                      transition: 'background-color 0.2s',
                      backgroundColor: user.banned ? '#fff5f5' : '#ffffff'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = user.banned ? '#ffe0e0' : '#f8f9fa'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = user.banned ? '#fff5f5' : '#ffffff'
                    }}
                  >
                    <td style={{ padding: '1rem', fontSize: '0.95rem', color: '#110a06', fontWeight: '500' }}>
                      {user.name}
                    </td>
                    <td style={{ padding: '1rem', fontSize: '0.95rem', color: '#6c757d' }}>
                      {user.email}
                    </td>
                    <td style={{ padding: '1rem' }}>
                      {getUserTypeBadge(user.userType)}
                    </td>
                    <td style={{ padding: '1rem' }}>
                      {user.banned ? (
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '12px',
                          fontSize: '0.8rem',
                          fontWeight: '600',
                          backgroundColor: '#f8d7da',
                          color: '#721c24'
                        }}>
                          Banned
                        </span>
                      ) : (
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '12px',
                          fontSize: '0.8rem',
                          fontWeight: '600',
                          backgroundColor: '#d1e7dd',
                          color: '#0f5132'
                        }}>
                          Active
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '1rem', fontSize: '0.9rem', color: '#6c757d' }}>
                      {formatDate(user.createdAt)}
                    </td>
                    <td style={{ padding: '1rem', textAlign: 'center' }}>
                      <button
                        onClick={() => toggleBanUser(user.id)}
                        style={{
                          padding: '6px 12px',
                          backgroundColor: user.banned ? '#198754' : '#dc3545',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontSize: '0.85rem',
                          fontWeight: '500',
                          transition: 'background-color 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = user.banned ? '#157347' : '#bb2d3b'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = user.banned ? '#198754' : '#dc3545'
                        }}
                      >
                        <i className={`bi ${user.banned ? 'bi-check-circle' : 'bi-x-circle'}`} style={{ marginRight: '0.25rem' }}></i>
                        {user.banned ? 'Unban' : 'Ban'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

export default UserManagement

