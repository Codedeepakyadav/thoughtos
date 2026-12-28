// Sample captures for first-time exploration (clearly labeled as demo samples).
// Users can remove them in one click from Settings or individually.
import type { CaptureNote } from '../types';

const now = Date.now();
const min = 60 * 1000;
const hr = 60 * min;

export function createSampleNotes(): CaptureNote[] {
  return [
    {
      id: 'sample-hinglish-app',
      createdAt: now - 35 * min,
      updatedAt: now - 35 * min,
      title: 'Weekend chai pop-up & QR menu concept',
      kind: 'mixed',
      category: 'creative',
      summary:
        'A cozy Sunday morning chai pop-up idea with a single-page QR menu, cardamom/ginger tasting trio, and pre-orders via WhatsApp. Follow up with Rohan on cups and confirm the terrace space.',
      keyPoints: [
        'Offer a 3-cup tasting flight: Masala, Adrak-Tulsi, and Rose Cardamom.',
        'Collect Saturday night pre-orders so nothing is wasted.',
        'Keep branding super minimal — kraft cups with a stamped Suno-style logo.',
      ],
      rawTranscript:
        'Suno yaar ek idea aaya hai — Sunday morning terrace pe ek chhota chai pop-up kar sakte hain, teen flavour ka tasting flight rakhenge masala adrak aur rose elaichi. Kal Rohan ko message karna hai cups aur stamp ke liye aur WhatsApp pe pre-order link banana zaroori hai.',
      englishTranslation:
        'Listen, I got an idea — we could host a small chai pop-up on the terrace Sunday morning, featuring a three-flavor tasting flight: masala, ginger, and rose cardamom. Tomorrow I need to message Rohan for cups and stamps, and creating a WhatsApp pre-order link is urgent.',
      detectedLanguage: 'Hinglish',
      speechLangCode: 'hi-IN',
      todos: [
        {
          id: 't-sample-1',
          text: 'Message Rohan about kraft cups and logo stamp',
          completed: false,
          priority: 'medium',
          dueLabel: 'Tomorrow',
          createdAt: now - 35 * min,
        },
        {
          id: 't-sample-2',
          text: 'Create WhatsApp pre-order link for Sunday batch',
          completed: false,
          priority: 'high',
          dueLabel: 'This week',
          createdAt: now - 35 * min,
        },
        {
          id: 't-sample-3',
          text: 'Confirm terrace availability for Sunday morning',
          completed: true,
          priority: 'low',
          dueLabel: 'Today',
          createdAt: now - 35 * min,
        },
      ],
      tags: ['chai-popup', 'side-project', 'weekend'],
      hasAudio: false,
      needsReview: false,
      starred: true,
      isSample: true,
      engineUsed: 'browser-local',
    },
    {
      id: 'sample-hindi-errands',
      createdAt: now - 3 * hr,
      updatedAt: now - 3 * hr,
      title: 'Evening groceries & dentist reschedule',
      kind: 'todo',
      category: 'errands',
      summary:
        'Quick evening run to pick up fresh vegetables, oats, and coffee beans. Also call the dental clinic before 6 PM to shift Friday’s checkup to next Tuesday.',
      keyPoints: [
        'Buy spinach, tomatoes, oats, and medium-roast coffee beans.',
        'Reschedule Friday dental checkup to Tuesday afternoon.',
      ],
      rawTranscript:
        'आज शाम को ऑफिस के बाद सब्जी लेनी है — पालक, टमाटर, ओट्स और कॉफ़ी बीन्स। और हाँ, शाम छह बजे से पहले डेंटिस्ट को कॉल करके फ्राइडे का अपॉइंटमेंट ट्यूज़डे को शिफ्ट करना है।',
      englishTranslation:
        'This evening after work I need to buy vegetables — spinach, tomatoes, oats, and coffee beans. Also, call the dentist before 6 PM to move Friday’s appointment to Tuesday.',
      detectedLanguage: 'Hindi',
      speechLangCode: 'hi-IN',
      todos: [
        {
          id: 't-sample-4',
          text: 'Call dentist before 6 PM to shift Friday slot to Tuesday',
          completed: false,
          priority: 'high',
          dueLabel: 'Today · 6 PM',
          createdAt: now - 3 * hr,
        },
        {
          id: 't-sample-5',
          text: 'Pick up spinach, tomatoes, oats, and coffee beans',
          completed: false,
          priority: 'medium',
          dueLabel: 'Today',
          createdAt: now - 3 * hr,
        },
      ],
      tags: ['groceries', 'health', 'calls'],
      hasAudio: false,
      needsReview: true,
      reviewReason: 'Time phrase "शाम छह बजे" detected — tap to verify deadline.',
      starred: false,
      isSample: true,
      engineUsed: 'browser-local',
    },
    {
      id: 'sample-product-spark',
      createdAt: now - 9 * hr,
      updatedAt: now - 9 * hr,
      title: 'Voice-first habit tracker onboarding flow',
      kind: 'idea',
      category: 'product',
      summary:
        'Instead of long setup forms, ask new users one spoken question: "What are two small habits you care about this month?" Turn their voice reply straight into a daily checklist card.',
      keyPoints: [
        'Zero-typing onboarding reduces drop-off on mobile.',
        'Keep the original spoken quote pinned at the top as personal motivation.',
      ],
      rawTranscript:
        'Ooh quick product spark — what if onboarding didn’t have ten boring checkboxes? Just ask people one voice question, like what two small habits matter this month, and turn their answer right into a clean daily card with their own quote.',
      englishTranslation:
        'Quick product spark: replace multi-step onboarding checkboxes with a single spoken prompt asking for two small habits that matter this month, then convert the reply into a daily checklist card featuring their own quote.',
      detectedLanguage: 'English',
      speechLangCode: 'en-IN',
      todos: [
        {
          id: 't-sample-6',
          text: 'Sketch 2-screen voice onboarding wireframe',
          completed: false,
          priority: 'medium',
          dueLabel: 'This week',
          createdAt: now - 9 * hr,
        },
      ],
      tags: ['ux', 'voice-first', 'app-idea'],
      hasAudio: false,
      needsReview: false,
      starred: true,
      isSample: true,
      engineUsed: 'browser-local',
    },
  ];
}
