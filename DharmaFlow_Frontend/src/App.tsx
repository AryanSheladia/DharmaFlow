import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";

import Header from "@/components/Header";
import Home from "@/pages/Home";
import Courses from "@/pages/Courses";
import CourseDetail from "@/pages/CourseDetail";
import Dashboard from "@/pages/Dashboard";
import MentorArea from "@/pages/MentorArea";
import Login from "@/pages/Login";
import Signup from "@/pages/Signup";
import NotFound from "@/pages/NotFound";
import EditCourse from "@/pages/mentor/EditCourse.tsx";

import RequireAuth from "@/components/RequireAuth";
import MentorRoute from "@/components/MentorRoute";

// mentor pages
import CreateCourse from "@/pages/mentor/CreateCourse";
import ManageCourseContent from "@/pages/mentor/ManageCourseContent";

// learning page
import LearnCourse from "@/pages/LearnCourse";

// ✅ NEW: quiz page
import Quiz from "@/pages/Quiz";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-background">
            <Header />
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/courses" element={<Courses />} />
              <Route path="/course/:id" element={<CourseDetail />} />

              {/* Learning page (both aliases) */}
              <Route
                path="/learn/:id"
                element={
                  <RequireAuth>
                    <LearnCourse />
                  </RequireAuth>
                }
              />
              <Route
                path="/courses/:id/learn"
                element={
                  <RequireAuth>
                    <LearnCourse />
                  </RequireAuth>
                }
              />

              {/* ✅ NEW: Quiz page (both aliases) */}
              <Route
                path="/quiz/:id"
                element={
                  <RequireAuth>
                    <Quiz />
                  </RequireAuth>
                }
              />
              <Route
                path="/courses/:id/quiz"
                element={
                  <RequireAuth>
                    <Quiz />
                  </RequireAuth>
                }
              />

              <Route
                path="/dashboard"
                element={
                  <RequireAuth>
                    <Dashboard />
                  </RequireAuth>
                }
              />

              {/* mentor suite */}
              <Route
                path="/mentor"
                element={
                  <MentorRoute>
                    <MentorArea />
                  </MentorRoute>
                }
              />
              <Route
                path="/mentor/courses/new"
                element={
                  <MentorRoute>
                    <CreateCourse />
                  </MentorRoute>
                }
              />
              <Route
                path="/mentor/courses/:id/content"
                element={
                  <MentorRoute>
                    <ManageCourseContent />
                  </MentorRoute>
                }
              />
              <Route
                path="/mentor/courses/:id/edit"
                element={
                  <MentorRoute>
                    <EditCourse />
                  </MentorRoute>
                }
              />

              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="*" element={<NotFound />} />
            </Routes>

            <Toaster />
            <Sonner />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
