import { useState } from 'react';
import Banner from '@/components/Banner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { studySessionAPI, dashboardAPI } from '@/lib/api';
import { AlertCircle, CheckCircle } from 'lucide-react';

const RESET_HISTORY_PHRASE = 'রিসেট হিস্ট্রি';
const FULL_RESET_PHRASE = 'সম্পূর্ণ রিসেট';

export default function Settings() {
  const [resetHistoryInput, setResetHistoryInput] = useState('');
  const [fullResetInput, setFullResetInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleResetHistory = async () => {
    if (resetHistoryInput !== RESET_HISTORY_PHRASE) {
      setMessage({ type: 'error', text: `"${RESET_HISTORY_PHRASE}" টাইপ করে নিশ্চিত করুন` });
      return;
    }

    try {
      setLoading(true);
      await studySessionAPI.resetHistory();
      setMessage({ type: 'success', text: 'স্টাডি হিস্ট্রি সফলভাবে রিসেট হয়েছে' });
      setResetHistoryInput('');
    } catch (error) {
      setMessage({ type: 'error', text: 'হিস্ট্রি রিসেট করতে ব্যর্থ হয়েছে' });
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleFullReset = async () => {
    if (fullResetInput !== FULL_RESET_PHRASE) {
      setMessage({ type: 'error', text: `"${FULL_RESET_PHRASE}" টাইপ করে নিশ্চিত করুন` });
      return;
    }

    try {
      setLoading(true);
      await dashboardAPI.fullReset();
      setMessage({ type: 'success', text: 'সমস্ত ডেটা সফলভাবে রিসেট হয়েছে' });
      setFullResetInput('');
    } catch (error) {
      setMessage({ type: 'error', text: 'সম্পূর্ণ রিসেট করতে ব্যর্থ হয়েছে' });
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Banner title="সেটিংস" subtitle="আপনার পছন্দ এবং ডেটা পরিচালনা করুন" />

      <div className="max-w-2xl mx-auto px-4 md:px-6 pb-8">
        {message && (
          <div
            className={`mb-6 p-4 rounded-lg flex gap-3 ${
              message.type === 'success'
                ? 'bg-green-50 border border-green-200 text-green-800'
                : 'bg-red-50 border border-red-200 text-red-800'
            }`}
          >
            {message.type === 'success' ? (
              <CheckCircle size={20} className="flex-shrink-0" />
            ) : (
              <AlertCircle size={20} className="flex-shrink-0" />
            )}
            <p>{message.text}</p>
          </div>
        )}

        {/* Data Management */}
        <Card className="mb-6">
          <CardHeader>
            <h2 className="text-xl font-bold text-gray-900">ডেটা ব্যবস্থাপনা</h2>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Reset History */}
              <div className="pb-6 border-b border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-3">স্টাডি হিস্ট্রি রিসেট করুন</h3>
                <p className="text-sm text-gray-600 mb-4">
                  সমস্ত স্টাডি সেশন এবং অগ্রগতি ডেটা সাফ করুন, কিন্তু শব্দ এবং গ্রুপ রাখুন।
                </p>
                <div className="space-y-2">
                  <Input
                    type="text"
                    placeholder={`'${RESET_HISTORY_PHRASE}' টাইপ করে নিশ্চিত করুন`}
                    value={resetHistoryInput}
                    onChange={(e) => {
                      setResetHistoryInput(e.target.value);
                      setMessage(null);
                    }}
                    label="নিশ্চিতকরণ"
                  />
                  <Button
                    variant="destructive"
                    onClick={handleResetHistory}
                    disabled={loading || resetHistoryInput !== RESET_HISTORY_PHRASE}
                  >
                    হিস্ট্রি রিসেট করুন
                  </Button>
                </div>
              </div>

              {/* Full Reset */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-3">সম্পূর্ণ রিসেট</h3>
                <p className="text-sm text-gray-600 mb-4">
                  শব্দ, গ্রুপ এবং স্টাডি সেশন সহ সমস্ত ডেটা মুছে ফেলুন। এটি পরিবর্তন করা যায় না।
                </p>
                <div className="space-y-2">
                  <Input
                    type="text"
                    placeholder={`'${FULL_RESET_PHRASE}' টাইপ করে নিশ্চিত করুন`}
                    value={fullResetInput}
                    onChange={(e) => {
                      setFullResetInput(e.target.value);
                      setMessage(null);
                    }}
                    label="নিশ্চিতকরণ"
                  />
                  <Button
                    variant="destructive"
                    onClick={handleFullReset}
                    disabled={loading || fullResetInput !== FULL_RESET_PHRASE}
                  >
                    সম্পূর্ণ রিসেট করুন
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
