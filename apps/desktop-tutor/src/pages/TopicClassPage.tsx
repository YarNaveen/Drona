import { useMemo } from 'react';
import { ClassroomPage } from './ClassroomPage';
import { navigate } from '../lib/router';
import { SUBJECTS, setLearned } from '../lib/topics';
import { topicClass, topicLessonId } from '../lib/topicClass';

/** One library topic, taught by Drona in the classroom. Loaded on demand with the topics. */
export default function TopicClassPage({ topicId }: { topicId: string }) {
  const c = useMemo(() => topicClass(topicId), [topicId]);
  if (!c) {
    return (
      <div className="lab-loading">
        <p>This class isn't available yet.</p>
        <a className="btn" href="#/topics">
          See all topics
        </a>
      </div>
    );
  }
  const subject = SUBJECTS.find((s) => s.id === c.ref.chapter.subject)!;
  return (
    <ClassroomPage
      key={c.lesson.id}
      lesson={c.lesson}
      topic={{
        kicker: `${subject.title} · ${c.ref.chapter.title}`,
        previous: c.previous,
        next: c.next ? { title: c.next.topic.title, go: () => navigate(`/class/${topicLessonId(c.next!.topic.id)}`) } : undefined,
        onTry: () => navigate(`/topics/${topicId}#try`),
        onFinish: () => setLearned(topicId, true),
        exit: `/topics/${topicId}`,
      }}
    />
  );
}
