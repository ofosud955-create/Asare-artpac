import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../lib/authContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { MATERIAL_MAP, MATERIALS, MaterialId, TextureParams } from '../lib/materials';

type TopicCategory = 'Critique' | 'Material Study' | 'Code & Shaders' | 'Open Studio';

interface ClassTopic {
  id: string;
  title: string;
  prompt: string;
  category: TopicCategory;
  authorId: string;
  authorName: string;
  materialRef: MaterialId;
  createdAt?: Timestamp | null;
}

interface ClassMessage {
  id: string;
  topicId: string;
  authorId: string;
  authorName: string;
  text: string;
  materialRef?: MaterialId;
  seedRef?: number;
  createdAt?: Timestamp | null;
}

interface ArtClassViewProps {
  currentParams: TextureParams;
  onLoadRecipeRef: (material: MaterialId, seed?: number) => void;
  onOpenAccount: () => void;
}

const CATEGORIES: ('All' | TopicCategory)[] = [
  'All',
  'Critique',
  'Material Study',
  'Code & Shaders',
  'Open Studio',
];

const STARTER_TOPICS: {
  title: string;
  prompt: string;
  category: TopicCategory;
  materialRef: MaterialId;
  openingNote: string;
}[] = [
  {
    title: 'Making bark fissures follow curved branches',
    prompt: 'Share how you adjust Sketch Influence and Organic Warp when your pencil strokes bend sharply around a tree knot.',
    category: 'Material Study',
    materialRef: 'bark',
    openingNote: 'Try setting Influence around 82% and lowering Warp to 38% so the Sobel tangent pulls ridges cleanly around the knot instead of breaking them up.',
  },
  {
    title: 'Warm vs. cool lighting in relief normal maps',
    prompt: 'Post a light angle that brings out subtle paper tooth or wind sand ripples without flattening the midtones.',
    category: 'Critique',
    materialRef: 'sand',
    openingNote: 'A low grazing azimuth between 15° and 30° catches dune crests best while keeping troughs soft.',
  },
  {
    title: 'Comparing GLSL shaders with SVG feTurbulence',
    prompt: 'When do you reach for a real-time WebGL fragment shader versus a lightweight SVG filter or CSS noise layer?',
    category: 'Code & Shaders',
    materialRef: 'paper',
    openingNote: 'SVG filters shine for crisp vector icons and subtle grain on documents; GLSL is essential once you need sketch-directed flow fields and normal-map lighting.',
  },
  {
    title: 'Weekly texture study check-in',
    prompt: 'What natural surface are you translating from your sketchbook this week—river stone, moss, water, or something new?',
    category: 'Open Studio',
    materialRef: 'moss',
    openingNote: 'I sketched a few contour rings from a mossy boulder and bumped Fractal Octaves to 6 to get that velvety tufted edge.',
  },
];

function formatRelativeTime(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  const date = ts.toDate();
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const ArtClassView: React.FC<ArtClassViewProps> = ({
  currentParams,
  onLoadRecipeRef,
  onOpenAccount,
}) => {
  const { user, profile, avatarSrc, isDeveloper, authReady, signInWithGoogle, isSigningIn } = useAuth();
  const [topics, setTopics] = useState<ClassTopic[]>([]);
  const [topicsLoaded, setTopicsLoaded] = useState(false);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ClassMessage[]>([]);
  const [activeCategory, setActiveCategory] = useState<'All' | TopicCategory>('All');

  // New topic form
  const [showNewTopic, setShowNewTopic] = useState(false);
  const [topicTitle, setTopicTitle] = useState('');
  const [topicPrompt, setTopicPrompt] = useState('');
  const [topicCategory, setTopicCategory] = useState<TopicCategory>('Critique');
  const [topicMaterial, setTopicMaterial] = useState<MaterialId>(currentParams.material);
  const [isCreatingTopic, setIsCreatingTopic] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Composer state
  const [draftMessage, setDraftMessage] = useState('');
  const [attachRecipe, setAttachRecipe] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Live subscription to art class topics
  useEffect(() => {
    if (!authReady || !user) {
      setTopics([]);
      setTopicsLoaded(false);
      return;
    }

    const q = query(
      collection(db, 'classTopics'),
      where('visibility', '==', 'class'),
      orderBy('createdAt', 'desc'),
      limit(30),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ClassTopic[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title,
            prompt: data.prompt,
            category: data.category as TopicCategory,
            authorId: data.authorId,
            authorName: data.authorName,
            materialRef: data.materialRef as MaterialId,
            createdAt: data.createdAt as Timestamp | null,
          };
        });
        setTopics(list);
        setTopicsLoaded(true);
        setSelectedTopicId((prev) => {
          if (prev && list.some((t) => t.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'classTopics');
      },
    );

    return unsubscribe;
  }, [authReady, user]);

  // Live subscription to messages inside the active topic
  useEffect(() => {
    if (!authReady || !user || !selectedTopicId) {
      setMessages([]);
      return;
    }

    const path = `classTopics/${selectedTopicId}/messages`;
    const q = query(
      collection(db, 'classTopics', selectedTopicId, 'messages'),
      where('visibility', '==', 'class'),
      where('topicId', '==', selectedTopicId),
      orderBy('createdAt', 'asc'),
      limit(60),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ClassMessage[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            topicId: data.topicId,
            authorId: data.authorId,
            authorName: data.authorName,
            text: data.text,
            materialRef: data.materialRef as MaterialId | undefined,
            seedRef: typeof data.seedRef === 'number' ? data.seedRef : undefined,
            createdAt: data.createdAt as Timestamp | null,
          };
        });
        setMessages(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, user, selectedTopicId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, selectedTopicId]);

  const filteredTopics = useMemo(() => {
    if (activeCategory === 'All') return topics;
    return topics.filter((t) => t.category === activeCategory);
  }, [topics, activeCategory]);

  const activeTopic = useMemo(
    () => topics.find((t) => t.id === selectedTopicId) ?? null,
    [topics, selectedTopicId],
  );

  const authorDisplayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Artist';

  const handleLoadStarters = async () => {
    if (!user || isSeeding) return;
    setIsSeeding(true);
    setFormError(null);
    try {
      const batch = writeBatch(db);
      for (const starter of STARTER_TOPICS) {
        const topicRef = doc(collection(db, 'classTopics'));
        batch.set(topicRef, {
          title: starter.title,
          prompt: starter.prompt,
          category: starter.category,
          authorId: user.uid,
          authorName: authorDisplayName.slice(0, 60),
          materialRef: starter.materialRef,
          visibility: 'class',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const msgRef = doc(collection(db, 'classTopics', topicRef.id, 'messages'));
        batch.set(msgRef, {
          topicId: topicRef.id,
          authorId: user.uid,
          authorName: authorDisplayName.slice(0, 60),
          text: starter.openingNote,
          materialRef: starter.materialRef,
          visibility: 'class',
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'classTopics');
    } finally {
      setIsSeeding(false);
    }
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const title = topicTitle.trim().slice(0, 100);
    const prompt = topicPrompt.trim().slice(0, 420);
    if (title.length < 3 || prompt.length < 5) {
      setFormError('Please enter a short title and discussion prompt.');
      return;
    }

    setIsCreatingTopic(true);
    setFormError(null);
    try {
      const docRef = await addDoc(collection(db, 'classTopics'), {
        title,
        prompt,
        category: topicCategory,
        authorId: user.uid,
        authorName: authorDisplayName.slice(0, 60),
        materialRef: topicMaterial,
        visibility: 'class',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedTopicId(docRef.id);
      setTopicTitle('');
      setTopicPrompt('');
      setShowNewTopic(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'classTopics');
    } finally {
      setIsCreatingTopic(false);
    }
  };

  const handleDeleteTopic = async (topicId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'classTopics', topicId));
      if (selectedTopicId === topicId) {
        setSelectedTopicId(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classTopics/${topicId}`);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedTopicId) return;
    const text = draftMessage.trim().slice(0, 800);
    if (!text) return;

    setIsSending(true);
    setFormError(null);
    try {
      const payload: Record<string, unknown> = {
        topicId: selectedTopicId,
        authorId: user.uid,
        authorName: authorDisplayName.slice(0, 60),
        text,
        visibility: 'class',
        createdAt: serverTimestamp(),
      };
      if (attachRecipe) {
        payload.materialRef = currentParams.material;
        payload.seedRef = Math.min(9999, Math.max(1, Math.round(currentParams.seed)));
      }
      await addDoc(collection(db, 'classTopics', selectedTopicId, 'messages'), payload);
      setDraftMessage('');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `classTopics/${selectedTopicId}/messages`,
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!user || !selectedTopicId) return;
    try {
      await deleteDoc(doc(db, 'classTopics', selectedTopicId, 'messages', messageId));
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `classTopics/${selectedTopicId}/messages/${messageId}`,
      );
    }
  };

  if (!authReady) {
    return (
      <section className="mx-auto flex max-w-[1200px] items-center justify-center px-6 py-24 text-sm text-[#595f5a]">
        Loading art class room...
      </section>
    );
  }

  if (!user) {
    return (
      <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-6 py-12">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-5 rounded-xl border border-[#e2e4e1] bg-white p-8 text-center">
          <h1
            className="text-2xl font-semibold tracking-tight text-[#181a18] sm:text-3xl"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Join the Art Class Conversation
          </h1>
          <p className="text-sm leading-relaxed text-[#555b56]">
            Create your asare-artpac artist account with Google Sign-In to save procedural texture
            recipes, share critique prompts, and discuss techniques live with classmates.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={isSigningIn}
            className="rounded-lg bg-[#2d4a3e] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#223930] disabled:opacity-60 whitespace-nowrap"
          >
            {isSigningIn ? 'Signing in...' : 'Sign In / Create Account'}
          </button>
          <p className="text-xs text-[#6a706b]">
            Uses your Google account. Your email stays private and is never shown to other
            members.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-2xl flex-col gap-1.5">
          <h1
            className="text-2xl font-semibold tracking-tight text-[#181a18] sm:text-3xl"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Art Class Conversation
          </h1>
          <p className="text-sm leading-relaxed text-[#555b56]">
            Trade critiques, shader tips, and sketch notes in real time. Attach your current
            material so classmates can load your exact procedural settings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenAccount}
            className="rounded-lg border border-[#d8dbd7] bg-white px-3.5 py-2 text-xs font-medium text-[#181a18] transition-colors hover:bg-[#f0f1ef] whitespace-nowrap shrink-0"
          >
            Posting as {authorDisplayName}
          </button>
          <button
            type="button"
            onClick={() => setShowNewTopic((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2d4a3e] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#223930] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Topic</span>
          </button>
        </div>
      </div>

      {showNewTopic && (
        <form
          onSubmit={handleCreateTopic}
          className="flex flex-col gap-4 rounded-xl border border-[#d8dbd7] bg-white p-5"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-[#2d322e]">
              Topic Title
              <input
                type="text"
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                maxLength={100}
                placeholder="e.g., Softening hard edges in River Stone strata"
                className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-sm font-normal text-[#181a18] placeholder:text-[#8b918c]"
                required
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-[#2d322e]">
                Category
                <select
                  value={topicCategory}
                  onChange={(e) => setTopicCategory(e.target.value as TopicCategory)}
                  className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-sm font-normal text-[#181a18]"
                >
                  <option value="Critique">Critique</option>
                  <option value="Material Study">Material Study</option>
                  <option value="Code & Shaders">Code & Shaders</option>
                  <option value="Open Studio">Open Studio</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-medium text-[#2d322e]">
                Material Reference
                <select
                  value={topicMaterial}
                  onChange={(e) => setTopicMaterial(e.target.value as MaterialId)}
                  className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-sm font-normal text-[#181a18]"
                >
                  {MATERIALS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-[#2d322e]">
            Discussion Prompt
            <textarea
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              maxLength={420}
              rows={2}
              placeholder="Ask for feedback or share what you discovered while sketching..."
              className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-sm font-normal text-[#181a18] placeholder:text-[#8b918c]"
              required
            />
          </label>

          {formError && <p className="text-xs text-[#9f2d2d]">{formError}</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewTopic(false)}
              className="rounded-lg border border-[#d8dbd7] px-3.5 py-2 text-xs font-medium text-[#474d48] hover:bg-[#f0f1ef]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreatingTopic}
              className="rounded-lg bg-[#2d4a3e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#223930] disabled:opacity-60"
            >
              {isCreatingTopic ? 'Publishing...' : 'Post Topic'}
            </button>
          </div>
        </form>
      )}

      {/* Category Filter */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#ebebea] p-1 self-start">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === cat
                ? 'bg-white text-[#181a18] shadow-xs'
                : 'text-[#555b56] hover:text-[#181a18]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Main Split: Topics list + Live Thread */}
      {topicsLoaded && topics.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-[#e2e4e1] bg-white px-6 py-16 text-center">
          <MessageSquare className="h-6 w-6 text-[#6a706b]" />
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="text-base font-semibold text-[#181a18]">
              No class threads yet
            </h2>
            <p className="text-xs leading-relaxed text-[#555b56]">
              Start the conversation with your own critique topic, or load a small set of art
              class starter prompts.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowNewTopic(true)}
              className="rounded-lg bg-[#2d4a3e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#223930]"
            >
              Start a Topic
            </button>
            <button
              type="button"
              onClick={() => void handleLoadStarters()}
              disabled={isSeeding}
              className="rounded-lg border border-[#d8dbd7] bg-white px-4 py-2 text-xs font-medium text-[#181a18] hover:bg-[#f0f1ef] disabled:opacity-60"
            >
              {isSeeding ? 'Loading Prompts...' : 'Load Starter Prompts'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Topic Rail */}
          <div className="flex flex-col gap-2">
            {filteredTopics.map((topic) => {
              const selected = topic.id === selectedTopicId;
              const mat = MATERIAL_MAP[topic.materialRef];
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setSelectedTopicId(topic.id)}
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left transition-colors ${
                    selected
                      ? 'border-[#2d4a3e] bg-white'
                      : 'border-[#e2e4e1] bg-[#fafbfa] hover:border-[#c2c7c1] hover:bg-white'
                  }`}
                >
                  <div className="flex w-full items-center gap-1.5 text-[11px] text-[#595f5a]">
                    <span>{topic.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{mat?.name}</span>
                  </div>
                  <h3 className="text-sm font-semibold leading-snug text-[#181a18]">
                    {topic.title}
                  </h3>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#6a706b]">
                    <span>{topic.authorName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(topic.createdAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Discussion Thread */}
          <div className="flex min-h-[500px] flex-col overflow-hidden rounded-xl border border-[#e2e4e1] bg-white">
            {activeTopic ? (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-[#e8eae7] p-5">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#595f5a]">
                      <span>{activeTopic.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{MATERIAL_MAP[activeTopic.materialRef]?.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>Started by {activeTopic.authorName}</span>
                    </div>
                    <h2
                      className="text-xl font-semibold text-[#181a18]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {activeTopic.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-[#474d48]">
                      {activeTopic.prompt}
                    </p>
                  </div>

                  {(activeTopic.authorId === user.uid || isDeveloper) && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteTopic(activeTopic.id)}
                      className="rounded-md p-1.5 text-[#6a706b] hover:bg-[#f2f3f1] hover:text-[#9f2d2d]"
                      title="Delete topic"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Messages List */}
                <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
                  {messages.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#6a706b]">
                      No replies yet. Share the first critique or observation below.
                    </p>
                  ) : (
                    messages.map((msg) => {
                      const isSelf = msg.authorId === user.uid;
                      const mat = msg.materialRef ? MATERIAL_MAP[msg.materialRef] : null;
                      return (
                        <div
                          key={msg.id}
                          className="flex flex-col gap-1.5 border-b border-[#f0f1ee] pb-4 last:border-b-0 last:pb-0"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              {isSelf && avatarSrc && (
                                <img
                                  src={avatarSrc}
                                  alt={msg.authorName}
                                  referrerPolicy="no-referrer"
                                  className="h-5 w-5 rounded-full border border-[#d8dbd7] object-cover"
                                />
                              )}
                              <span className="font-semibold text-[#181a18]">
                                {msg.authorName}
                                {isSelf ? ' (You)' : ''}
                              </span>
                              <span className="text-[#6a706b]">
                                {formatRelativeTime(msg.createdAt)}
                              </span>
                            </div>

                            {(isSelf || isDeveloper) && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteMessage(msg.id)}
                                className="text-[#6a706b] hover:text-[#9f2d2d]"
                                title="Delete reply"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>

                          <p className="text-sm leading-relaxed text-[#2d322e]">
                            {msg.text}
                          </p>

                          {mat && (
                            <div className="flex items-center gap-2 pt-0.5 text-xs text-[#595f5a]">
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-[2px]"
                                style={{ backgroundColor: mat.swatches[1] }}
                              />
                              <span>{mat.name}</span>
                              {typeof msg.seedRef === 'number' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    Seed #{msg.seedRef}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onLoadRecipeRef(mat.id, msg.seedRef)}
                                className="font-medium text-[#2d4a3e] underline-offset-4 hover:underline"
                              >
                                Load in Studio
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Reply Composer */}
                <form
                  onSubmit={handleSendMessage}
                  className="flex flex-col gap-2.5 border-t border-[#e8eae7] bg-[#fafbfa] p-4"
                >
                  <textarea
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    maxLength={800}
                    rows={2}
                    placeholder="Add a critique, shader tip, or observation..."
                    className="w-full resize-none rounded-lg border border-[#d8dbd7] bg-white px-3 py-2 text-sm text-[#181a18] placeholder:text-[#8b918c]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#474d48]">
                      <input
                        type="checkbox"
                        checked={attachRecipe}
                        onChange={(e) => setAttachRecipe(e.target.checked)}
                        className="accent-[#2d4a3e]"
                      />
                      <span>
                        Attach {MATERIAL_MAP[currentParams.material].name} · Seed #
                        {currentParams.seed}
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSending || !draftMessage.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2d4a3e] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#223930] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{isSending ? 'Posting...' : 'Post Reply'}</span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-sm text-[#6a706b]">
                Select a conversation topic on the left.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
