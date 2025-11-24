import { Routes, Route } from 'react-router-dom'
import Header from './components/Header'
import Footer from './components/Footer'
import ScrollTop from './components/ScrollTop'
import RouteScrollToTop from './components/RouteScrollToTop'
import Preloader from './components/Preloader'
import Home from './pages/Home'
import CallCentre from './pages/CallCentre'
import TrainingWelcome from './pages/Training/Welcome'
import TrainingAuth from './pages/Training/Auth'
import TeacherOnboarding from './pages/Training/TeacherOnboarding'
import TrainingCatalog from './pages/Training/Catalog'
import CourseDetail from './pages/Training/CourseDetail'
import Checkout from './pages/Training/Checkout'
import StudentDashboard from './pages/Training/StudentDashboard'
import TeacherProfile from './pages/Training/TeacherProfile'
import TeacherCourses from './pages/Training/TeacherCourses'
import TeacherDashboard from './pages/Training/TeacherDashboard'
import PaymentManagement from './pages/Training/PaymentManagement'
import PaymentOverview from './pages/Training/PaymentOverview'
import AdminAuth from './pages/Training/AdminAuth'
import CourseModeration from './pages/Training/CourseModeration'
import UserManagement from './pages/Training/UserManagement'
import { useEffect } from 'react'
import AOS from 'aos'

function App() {
  useEffect(() => {
    AOS.init({
      duration: 600,
      easing: 'ease-in-out',
      once: true,
      mirror: false
    })
  }, [])

  return (
    <div className="App">
      <Preloader />
      <Header />
      <main className="main">
        <RouteScrollToTop />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/callcentre" element={<CallCentre />} />
          <Route path="/training" element={<TrainingWelcome />} />
          <Route path="/training/auth" element={<TrainingAuth />} />
          <Route path="/training/onboarding" element={<TeacherOnboarding />} />
          <Route path="/training/catalog" element={<TrainingCatalog />} />
          <Route path="/training/course/:id" element={<CourseDetail />} />
          <Route path="/training/checkout/:id" element={<Checkout />} />
          <Route path="/training/student" element={<StudentDashboard />} />
          <Route path="/training/teacher/:id" element={<TeacherProfile />} />
          <Route path="/training/teacher-courses" element={<TeacherCourses />} />
          <Route path="/training/teacher-dashboard" element={<TeacherDashboard />} />
          <Route path="/training/payment-management" element={<PaymentManagement />} />
          <Route path="/training/payment-overview" element={<PaymentOverview />} />
          <Route path="/training/admin-auth" element={<AdminAuth />} />
          <Route path="/training/course-moderation" element={<CourseModeration />} />
          <Route path="/training/user-management" element={<UserManagement />} />
        </Routes>
      </main>
      <Footer />
      <ScrollTop />
    </div>
  )
  
}

export default App

