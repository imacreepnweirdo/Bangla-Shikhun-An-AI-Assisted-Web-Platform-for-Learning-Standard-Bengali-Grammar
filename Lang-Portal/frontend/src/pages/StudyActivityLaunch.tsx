import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import Banner from '@/components/Banner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StudyActivity, GroupBasic } from '@/types';
import { studyActivityAPI, seedAPI } from '@/lib/api';
import sampleActivities from '@/data/sample-activities.json';
import { AlertCircle } from 'lucide-react';
import { t } from '@/lib/i18n';
import SamasaAnalysis from '@/components/activities/SamasaAnalysis';

export default function StudyActivityLaunch() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activity, setActivity] = useState<StudyActivity | null>(null);
  const [groups, setGroups] = useState<GroupBasic[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shondhiRules, setShondhiRules] = useState<any | null>(null);
  const [samasaRules, setSamasaRules] = useState<any | null>(null);

  useEffect(() => {
    const loadLaunchData = async () => {
      try {
        setLoading(true);
        if (!id) return;

        // attempt to fetch real launch data from backend API
        try {
          const launchData = await studyActivityAPI.getLaunchData(parseInt(id, 10));
          setActivity(launchData.activity);
          setGroups(launchData.groups);
          if (launchData.groups.length > 0) {
            setSelectedGroupId(launchData.groups[0].id);
          }

          if (launchData.activity.name === 'সন্ধি-বিচ্ছেদ' || parseInt(id, 10) === 6) {
            try {
              const shondhi = await seedAPI.getFile('shondhi_rules_data');
              setShondhiRules(shondhi);
            } catch (err) {
              console.error('failed to load sandhi rules', err);
            }
          }
          if (launchData.activity.name === 'সমাস বিশ্লেষণ' || parseInt(id, 10) === 2 || parseInt(id, 10) === 3 || parseInt(id, 10) === 7) {
            try {
              const samasa = await seedAPI.getFile('shomas_rules');
              setSamasaRules(samasa.bangla_grammar_samas_full_data || samasa);
            } catch (err) {
              console.error('failed to load samasa rules', err);
            }
          }
          return;
        } catch (apiErr) {
          // If backend is not available or returns 404, fall back to bundled sample data
          console.warn('Backend launch API failed, falling back to sample data', apiErr);
        }

        let activityFromSample = sampleActivities.find((a: any) => a.id === parseInt(id, 10));
        if (!activityFromSample && parseInt(id, 10) === 613) {
          activityFromSample = sampleActivities.find((a: any) => a.name === 'সমাস বিশ্লেষণ');
        }
        if (activityFromSample) {
          setActivity(activityFromSample as StudyActivity);
          // use a simple mock group list when backend isn't available
          const mockGroups: GroupBasic[] = [
            { id: 1, name: 'সাধারণিক শব্দ', words_count: 10 },
            { id: 2, name: 'ব্যাকরণিক শব্দ', words_count: 10 }
          ];
          setGroups(mockGroups);
          setSelectedGroupId(mockGroups[0].id);

          if (activityFromSample.name === 'সন্ধি-বিচ্ছেদ' || parseInt(id, 10) === 6) {
            try {
              const shondhi = await seedAPI.getFile('shondhi_rules_data');
              setShondhiRules(shondhi);
            } catch (err) {
              console.error('failed to load sandhi rules', err);
            }
          }
          if (activityFromSample.name === 'সমাস বিশ্লেষণ' || parseInt(id, 10) === 2 || parseInt(id, 10) === 3 || parseInt(id, 10) === 7) {
            try {
              const samasa = await seedAPI.getFile('shomas_rules');
              setSamasaRules(samasa.bangla_grammar_samas_full_data || samasa);
            } catch (err) {
              console.error('failed to load samasa rules', err);
            }
          }
        } else {
          setError(t('activities.not_found'));
        }
      } catch (err) {
        setError(t('activities.launch_error'));
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadLaunchData();
  }, [id]);

  const handleLaunch = async () => {
    if (!selectedGroupId || !activity) return;

    try {
      setLaunching(true);
      
      // Create mock session since backend API is not available
      const mockSession = {
        id: Date.now(), // Use timestamp as mock ID
        group_id: selectedGroupId,
        activity_id: activity.id
      };

      // Navigate to activity using React Router
      // Typing Tutor (Activity 1)
      if (activity.id === 1) {
        const url = `/study_activities/${activity.id}/typing_tutor?group_id=${selectedGroupId}&session_id=${mockSession.id}`;
        navigate(url);
      } else if (activity.name === 'সন্ধি-বিচ্ছেদ' || activity.id === 6) {
        // Route to Sandhi Bichhed activity
        const url = `/study_activities/${activity.id}/sandhi_bichhed`;
        navigate(url);      } else if (activity.name === 'সমাস বিশ্লেষণ' || activity.id === 2 || activity.id === 3 || activity.id === 7) {
        // Route to Samasa Analysis
        const url = `/study_activities/${activity.id}/samasa_analysis`;
        navigate(url);      } else {
        window.open(activity.url, '_blank');
      }

      // Optionally redirect for Typing Tutor only (with session redirect)
      if (activity.id === 1) {
        setTimeout(() => {
          navigate(`/study_sessions/${mockSession.id}`);
        }, 3000);
      }
    } catch (err) {
      setError(t('activities.session_error'));
      console.error(err);
      setLaunching(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">{t('common.loading')}</p>
      </div>
    );
  }

  if (!activity) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-red-500">{t('activities.not_found')}</p>
      </div>
    );
  }

  // for samasa, display activity content immediately and skip group selection
  if (activity.id === 2 || activity.id === 3 || activity.name === 'সমাস বিশ্লেষণ') {
    return <SamasaAnalysis />;
  }

  return (
    <>
      <Banner title={`${t('activities.launch')}: ${activity.name}`} />

      <div className="max-w-2xl mx-auto px-4 md:px-6 pb-8">
        <Card className="mb-6">
          <CardHeader>
            <h2 className="text-2xl font-bold text-gray-900">{activity.name}</h2>
            <p className="text-gray-600 mt-2">{activity.description}</p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-600">{t('activities.focus_area')}</p>
                <p className="font-semibold text-gray-900">{activity.focus}</p>
              </div>
              <div>
                <p className="text-gray-600">{t('activities.duration')}</p>
                <p className="font-semibold text-gray-900">
                  {activity.average_duration} {t('activities.minutes')}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg flex gap-3">
            <AlertCircle size={20} className="flex-shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}

        <Card>
          <CardHeader>
            <h3 className="text-xl font-bold text-gray-900">{t('activities.select_group')}</h3>
            <p className="text-gray-600 text-sm mt-2">
              {t('activities.choose_group')}
            </p>
          </CardHeader>
          <CardContent>
            {groups.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-gray-500 mb-4">{t('activities.no_groups')}</p>
                <Link to="/groups">
                  <Button>{t('activities.create_group')}</Button>
                </Link>
              </div>
            ) : (
              <>
                <div className="space-y-3 mb-6">
                  {groups.map((group) => (
                    <label
                      key={group.id}
                      className={`
                        flex items-center p-4 border rounded-lg cursor-pointer transition-colors
                        ${
                          selectedGroupId === group.id
                            ? 'border-bengal-500 bg-bengal-50'
                            : 'border-gray-200 hover:bg-gray-50'
                        }
                      `}
                    >
                      <input
                        type="radio"
                        name="group"
                        value={group.id}
                        checked={selectedGroupId === group.id}
                        onChange={(e) => setSelectedGroupId(parseInt(e.target.value))}
                        className="mr-3"
                      />
                      <div className="flex-1">
                        <p className="font-semibold text-gray-900">{group.name}</p>
                        {group.words_count && (
                          <p className="text-sm text-gray-600">
                            {group.words_count} {t('words.word')}
                          </p>
                        )}
                      </div>
                    </label>
                  ))}
                </div>

                <div className="flex gap-3">
                  <Button
                    onClick={handleLaunch}
                    disabled={!selectedGroupId || launching}
                    size="lg"
                    className="flex-1"
                  >
                    {launching ? t('activities.launching') : t('activities.launch_activity')}
                  </Button>
                  <Link to="/study_activities" className="flex-1">
                    <Button variant="outline" size="lg" className="w-full">
                      {t('common.cancel')}
                    </Button>
                  </Link>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {shondhiRules && (
          <Card className="mt-6">
            <CardHeader>
              <h3 className="text-xl font-bold text-gray-900">{t('sandhi_rules.title')}</h3>
            </CardHeader>
            <CardContent>
              {shondhiRules.map((cat: any) => (
                <div key={cat.category} className="mb-4">
                  <h4 className="font-semibold text-gray-800">{cat.category}</h4>
                  {cat.rules &&
                    cat.rules.map((r: any) => (
                      <p key={r.id} className="text-sm text-gray-700">
                        {r.formula || r.description}
                        {r.description && r.formula && ` – ${r.description}`}
                      </p>
                    ))}
                  {cat.subcategories &&
                    cat.subcategories.map((sub: any, idx: number) => (
                      <div key={idx} className="ml-4 mb-2">
                        <p className="font-medium text-gray-800">{sub.type || sub.description}</p>
                        {sub.formula && <p className="text-sm">{sub.formula}</p>}
                        {sub.examples &&
                          sub.examples.map((ex: string, i: number) => (
                            <p key={i} className="text-sm text-gray-600">• {ex}</p>
                          ))}
                        {sub.details &&
                          sub.details.map((d: any, i: number) => (
                            <p key={i} className="text-sm text-gray-600">
                              • {d.description}: {d.example}
                            </p>
                          ))}
                      </div>
                    ))}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
        {samasaRules && (
          <Card className="mt-6">
            <CardHeader>
              <h3 className="text-xl font-bold text-gray-900">{t('activities.samasa_analysis')}</h3>
            </CardHeader>
            <CardContent>
              {Object.entries(samasaRules).map(([catKey, catVal]: any) => {
                const title = catVal.definition || catKey;
                const categories = catVal.categories || {};
                return (
                  <div key={catKey} className="mb-4">
                    <h4 className="font-semibold text-gray-800">{title}</h4>
                    {Object.entries(categories).map(([subName, subVal]: any, idx:number) => {
                      let examples: string[] = [];
                      let desc = '';
                      if (Array.isArray(subVal)) {
                        examples = subVal;
                      } else if (typeof subVal === 'object') {
                        desc = subVal.definition || '';
                        Object.entries(subVal).forEach(([k,v]: any) => {
                          if (Array.isArray(v)) {
                            examples = examples.concat(v);
                          }
                        });
                      }
                      return (
                        <div key={idx} className="ml-4 mb-2">
                          <p className="font-medium text-gray-800">{subName}</p>
                          {desc && <p className="text-sm">{desc}</p>}
                          {examples.map((ex: string, i: number) => (
                            <p key={i} className="text-sm text-gray-600">• {ex}</p>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
