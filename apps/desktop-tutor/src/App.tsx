import { lazy, Suspense, useState } from 'react';
import { useSession } from './lib/auth';
import { BridgeProvider } from './lib/BridgeProvider';
import { courseById, lessonById } from './lib/courses';
import { useReminders } from './lib/reminders';
import { useRoute, type Route } from './lib/router';
import type { User } from './lib/auth';
import { AppShell } from './components/AppShell';
import { ClassroomPage } from './pages/ClassroomPage';
import { CoursesPage } from './pages/CoursesPage';
import { DashboardPage } from './pages/DashboardPage';
import { LessonPage } from './pages/LessonPage';
import { LoginPage } from './pages/LoginPage';
import { SchedulePage } from './pages/SchedulePage';
import { TrackPage } from './pages/TrackPage';
import { PracticePage } from './pages/PracticePage';
import { TestPage } from './pages/TestPage';
import { examById } from './lib/assess';

// Monaco is large; load the Code Lab only when a student opens it.
const LabPage = lazy(() => import('./pages/LabPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));


export function App() {
  const user = useSession();
  if (!user) return <LoginPage />;
  return (
    <BridgeProvider>
      <SignedIn user={user} />
    </BridgeProvider>
  );
}

function SignedIn({ user }: { user: User }) {
  const route = useRoute();
  const [search, setSearch] = useState('');
  useReminders();

  // The classroom and the Code Lab are full-screen experiences.
  if (route.name === 'class') {
    const lesson = lessonById(route.lessonId);
    return lesson ? <ClassroomPage key={lesson.id} lesson={lesson} /> : <FullNotFound />;
  }
  // Quizzes and exams: a focused test screen.
  if (route.name === 'quiz') {
    const lesson = lessonById(route.lessonId);
    return lesson ? <TestPage key={lesson.id} kind="quiz" lesson={lesson} /> : <FullNotFound />;
  }
  if (route.name === 'exam') {
    const exam = examById(route.examId);
    return exam ? <TestPage key={exam.id} kind="exam" exam={exam} /> : <FullNotFound />;
  }
  if (route.name === 'lab') {
    const lesson = lessonById(route.lessonId);
    return lesson ? (
      <Suspense fallback={<div className="lab-loading">Opening the Code Lab…</div>}>
        <LabPage key={lesson.id} lesson={lesson} />
      </Suspense>
    ) : (
      <FullNotFound />
    );
  }

  return (
    <AppShell user={user} route={route} search={search} onSearch={setSearch}>
      <Page route={route} user={user} search={search} />
    </AppShell>
  );
}

function Page({ route, user, search }: { route: Route; user: User; search: string }) {
  switch (route.name) {
    case 'courses':
      return <CoursesPage search={search} />;
    case 'track':
      return <TrackPage category={route.category} courseId={route.courseId} section={route.section} />;
    case 'course': {
      const course = courseById(route.id);
      return course ? <TrackPage category={course.category} courseId={course.id} section={route.section} /> : <NotFound />;
    }
    case 'schedule':
      return <SchedulePage />;
    case 'chat':
      return (
        <Suspense fallback={<div className="lab-loading">Opening chat…</div>}>
          <ChatPage chatId={route.chatId} />
        </Suspense>
      );
    case 'practice':
      return <PracticePage section={route.section} />;
    case 'learn': {
      const lesson = lessonById(route.lessonId);
      return lesson ? <LessonPage key={lesson.id} lesson={lesson} /> : <NotFound />;
    }
    default:
      return <DashboardPage user={user} />;
  }
}

function NotFound() {
  return (
    <div className="page">
      <div className="empty big">
        <p>We couldn't find that page.</p>
        <a className="btn" href="#/">
          Back to dashboard
        </a>
      </div>
    </div>
  );
}

function FullNotFound() {
  return (
    <div className="lab-loading">
      <p>This class isn't available yet.</p>
      <a className="btn" href="#/">
        Back to dashboard
      </a>
    </div>
  );
}
