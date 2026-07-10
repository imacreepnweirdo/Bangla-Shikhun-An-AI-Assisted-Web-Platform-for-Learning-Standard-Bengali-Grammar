import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Banner from '@/components/Banner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { studyActivityAPI } from '@/lib/api';
import sampleActivities from '@/data/sample-activities.json';
import { StudyActivity, StudySession } from '@/types';

export default function StudyActivityShow() {
  const { id } = useParams<{ id: string }>();
  const [activity, setActivity] = useState<StudyActivity | null>(null);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadActivityData = async () => {
      try {
        setLoading(true);
        if (!id) return;

        const activityId = parseInt(id);
        try {
          const [activityData, sessionsData] = await Promise.all([
            studyActivityAPI.getById(activityId),
            studyActivityAPI.getSessionsForActivity(activityId),
          ]);

          setActivity(activityData);
          setSessions(sessionsData);
        } catch (err) {
          // Fallback to sample data when backend not available or returns 404
          console.warn('Failed to load activity from backend, using sample data', err);
          const activityFromSample = sampleActivities.find((a: any) => a.id === activityId);
          if (activityFromSample) {
            setActivity(activityFromSample as StudyActivity);
            setSessions([]);
          } else {
            setActivity(null);
          }
        }
      } catch (err) {
        setError('Failed to load activity data');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadActivityData();
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!activity) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-red-500">Activity not found</p>
      </div>
    );
  }

  return (
    <>
      <Banner title={activity.name} />

      <div className="max-w-6xl mx-auto px-4 md:px-6 pb-8">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-gray-600">Focus Area</p>
              <p className="text-xl font-bold text-gray-900">{activity.focus}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-gray-600">Average Duration</p>
              <p className="text-xl font-bold text-gray-900">
                {activity.average_duration} min
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-gray-600">Released</p>
              <p className="text-xl font-bold text-gray-900">
                {activity.release_date}
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="mb-8">
          <CardHeader>
            <h2 className="text-xl font-bold text-gray-900">About this Activity</h2>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700">{activity.description}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-xl font-bold text-gray-900">
              Recent Sessions ({sessions.length})
            </h2>
          </CardHeader>
          <CardContent>
            {sessions.length === 0 ? (
              <p className="text-gray-500 text-center py-6">No sessions yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">
                        Group
                      </th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">
                        Date
                      </th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">
                        Items
                      </th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">
                        Correct
                      </th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">
                        Wrong
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((session) => (
                      <tr key={session.id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="py-3 px-4">{session.group_name}</td>
                        <td className="py-3 px-4">
                          {new Date(session.start_time).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4">{session.review_items_count}</td>
                        <td className="py-3 px-4 text-green-600 font-semibold">
                          {session.correct_count}
                        </td>
                        <td className="py-3 px-4 text-red-600 font-semibold">
                          {session.wrong_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
