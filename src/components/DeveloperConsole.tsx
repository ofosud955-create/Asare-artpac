import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  KeyRound,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { DEVELOPER_EMAIL, useAuth } from '../lib/authContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { MATERIAL_MAP, MATERIALS, NOISE_ALGORITHMS, MaterialId } from '../lib/materials';

interface AdminDoc {
  id: string;
  uid: string;
  note?: string;
}

interface TopicSummary {
  id: string;
  title: string;
  category: string;
  authorName: string;
  materialRef: MaterialId;
}

interface TextureSummary {
  id: string;
  title: string;
  ownerName: string;
  material: MaterialId;
  visibility: string;
  seed: number;
}

const SYSTEM_MODULES = [
  {
    name: 'WebGL GLSL Shader Engine',
    path: 'src/lib/shaders.ts',
    role: 'Computes Sobel flow fields, multi-octave fBm, domain warping, and finite-difference normal lighting on the GPU.',
  },
  {
    name: 'Procedural Noise Kernels',
    path: 'src/lib/shaders.ts',
    role: 'Implements Perlin (quintic fade), Simplex (triangular lattice), Value, and Worley cellular noise.',
  },
  {
    name: 'Canvas 2D Software Fallback',
    path: 'src/lib/shaders.ts',
    role: 'Provides CPU procedural rendering whenever WebGL is unavailable.',
  },
  {
    name: 'Multi-Language Code Exporter',
    path: 'src/lib/codeGenerators.ts',
    role: 'Generates live GLSL, JavaScript, SVG Filter, Python (NumPy), and CSS source snippets from studio parameters.',
  },
  {
    name: 'Sketch Canvas & Presets',
    path: 'src/components/SketchCanvas.tsx',
    role: 'Handles pressure-aware ink, charcoal, eraser, undo stack, local image upload, and 6 procedural presets.',
  },
  {
    name: 'Firebase Auth & Cloud Storage',
    path: 'src/lib/authContext.tsx · firestore.rules',
    role: 'Manages Google Sign-In, isolated artist profiles, saved texture recipes, and real-time art class threads.',
  },
];

const DATABASE_COLLECTIONS = [
  {
    path: '/admins/{adminId}',
    access: 'Developer only',
    fields: 'uid, note, grantedBy, createdAt',
  },
  {
    path: '/users/{userId}/public/profile',
    access: 'Signed-in read · Owner/Admin write',
    fields: 'uid, displayName, bio, studioFocus, timestamps',
  },
  {
    path: '/users/{userId}/private/info',
    access: 'Owner only (PII isolated)',
    fields: 'uid, email, createdAt, updatedAt',
  },
  {
    path: '/savedTextures/{textureId}',
    access: 'Owner / Class / Admin',
    fields: 'title, material, noiseType, noiseIntensity, scale, warp, relief, octaves, seed, visibility',
  },
  {
    path: '/classTopics/{topicId}',
    access: 'Signed-in class · Author/Admin edit',
    fields: 'title, prompt, category, authorId, authorName, materialRef, visibility',
  },
  {
    path: '/classTopics/{topicId}/messages/{messageId}',
    access: 'Signed-in class · Parent-gated create',
    fields: 'topicId, authorId, authorName, text, materialRef, seedRef, createdAt',
  },
];

const SECURITY_GATES = [
  'Default deny catch-all at root of Firestore rules',
  'Passwords & OAuth tokens are never stored in the app database',
  'Account email PII is isolated in /users/{uid}/private/info (owner-only)',
  'All writes require a verified email token (email_verified == true)',
  'Strict schema key allowlists and numeric/string size bounds on every write',
  'Parent existence checks prevent orphaned class conversation messages',
];

export const DeveloperConsole: React.FC = () => {
  const { user, isDeveloper, authReady, signInWithGoogle, isSigningIn } = useAuth();

  const [admins, setAdmins] = useState<AdminDoc[]>([]);
  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [textures, setTextures] = useState<TextureSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [webglSupported, setWebglSupported] = useState<boolean>(true);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminNote, setNewAdminNote] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [addingAdmin, setAddingAdmin] = useState(false);

  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      setWebglSupported(Boolean(c.getContext('webgl')));
    } catch {
      setWebglSupported(false);
    }
  }, []);

  const loadAdminData = async () => {
    if (!user || !isDeveloper) return;
    setLoading(true);
    try {
      const [adminsSnap, topicsSnap, texturesSnap] = await Promise.all([
        getDocs(query(collection(db, 'admins'), limit(30))),
        getDocs(query(collection(db, 'classTopics'), orderBy('createdAt', 'desc'), limit(40))),
        getDocs(query(collection(db, 'savedTextures'), orderBy('createdAt', 'desc'), limit(40))),
      ]);

      setAdmins(
        adminsSnap.docs.map((d) => ({
          id: d.id,
          uid: d.data().uid,
          note: d.data().note || '',
        })),
      );
      setTopics(
        topicsSnap.docs.map((d) => ({
          id: d.id,
          title: d.data().title,
          category: d.data().category,
          authorName: d.data().authorName,
          materialRef: d.data().materialRef as MaterialId,
        })),
      );
      setTextures(
        texturesSnap.docs.map((d) => ({
          id: d.id,
          title: d.data().title,
          ownerName: d.data().ownerName,
          material: d.data().material as MaterialId,
          visibility: d.data().visibility,
          seed: d.data().seed,
        })),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'developerConsole');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && user && isDeveloper) {
      void loadAdminData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, isDeveloper]);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isDeveloper) return;
    const uid = newAdminUid.trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
      setAdminError('Enter a valid Firebase User UID (letters, numbers, _ or -).');
      return;
    }

    setAddingAdmin(true);
    setAdminError(null);
    try {
      const note = newAdminNote.trim().slice(0, 120);
      await setDoc(doc(db, 'admins', uid), {
        uid,
        ...(note ? { note } : {}),
        grantedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setAdmins((prev) => [{ id: uid, uid, note }, ...prev.filter((a) => a.id !== uid)]);
      setNewAdminUid('');
      setNewAdminNote('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    try {
      await deleteDoc(doc(db, 'admins', uid));
      setAdmins((prev) => prev.filter((a) => a.id !== uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
    }
  };

  const handleDeleteTopic = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'classTopics', id));
      setTopics((prev) => prev.filter((t) => t.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classTopics/${id}`);
    }
  };

  const handleDeleteTexture = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'savedTextures', id));
      setTextures((prev) => prev.filter((t) => t.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `savedTextures/${id}`);
    }
  };

  if (!authReady) {
    return (
      <section className="mx-auto max-w-[1200px] px-6 py-20 text-center text-sm text-[#595f5a]">
        Checking developer access...
      </section>
    );
  }

  if (!user) {
    return (
      <section className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-16 text-center">
        <Lock className="h-6 w-6 text-[#595f5a]" />
        <h1
          className="text-2xl font-semibold text-[#181a18]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Developer Access Required
        </h1>
        <p className="text-sm text-[#555b56]">
          Sign in with the verified developer account to inspect system modules, authentication
          security, and class moderation tools.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          disabled={isSigningIn}
          className="rounded-lg bg-[#2d4a3e] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#223930] disabled:opacity-60"
        >
          {isSigningIn ? 'Signing in...' : 'Sign In with Google'}
        </button>
      </section>
    );
  }

  if (!isDeveloper) {
    return (
      <section className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-16 text-center">
        <ShieldCheck className="h-6 w-6 text-[#595f5a]" />
        <h1
          className="text-2xl font-semibold text-[#181a18]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Restricted Area
        </h1>
        <p className="text-sm leading-relaxed text-[#555b56]">
          Signed in as <span className="font-medium text-[#181a18]">{user.email}</span>. This
          console is restricted to the verified app developer ({DEVELOPER_EMAIL}) or UIDs
          granted inside the database.
        </p>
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
            Developer System Console
          </h1>
          <p className="text-sm leading-relaxed text-[#555b56]">
            Overview of asare-artpac&apos;s software modules, authentication and password security
            model, co-developer access, and classroom moderation controls.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAdminData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3.5 py-2 text-xs font-medium text-[#181a18] hover:bg-[#f0f1ef] disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Password & Authentication Architecture */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-xl border border-[#e2e4e1] bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#181a18]">
            <KeyRound className="h-4 w-4 text-[#2d4a3e]" />
            <span>Authentication & Password Security</span>
          </div>
          <p className="text-xs leading-relaxed text-[#555b56]">
            asare-artpac uses Firebase Authentication with Google Sign-In. Raw user passwords and
            private OAuth tokens are never stored, logged, or readable anywhere in this
            app—even by the developer.
          </p>
          <dl className="grid grid-cols-1 gap-2 border-t border-[#eceee9] pt-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[#6a706b]">Primary Owner</dt>
              <dd className="font-mono text-[#181a18]">{DEVELOPER_EMAIL}</dd>
            </div>
            <div>
              <dt className="text-[#6a706b]">Your Verification</dt>
              <dd className="font-medium text-[#2d4a3e]">
                {user.emailVerified ? 'Verified Email' : 'Unverified'}
              </dd>
            </div>
            <div>
              <dt className="text-[#6a706b]">Sign-In Provider</dt>
              <dd className="text-[#181a18]">Google OAuth (Popup)</dd>
            </div>
            <div>
              <dt className="text-[#6a706b]">Your Firebase UID</dt>
              <dd className="truncate font-mono text-[11px] text-[#181a18]" title={user.uid}>
                {user.uid}
              </dd>
            </div>
          </dl>
          <p className="rounded-lg bg-[#f6f7f5] px-3 py-2 text-[11px] leading-relaxed text-[#474d48]">
            To enable Email/Password login, configure password resets, or adjust API keys and
            secrets, open the Firebase Console Authentication tab for project{' '}
            <span className="font-mono">{firebaseConfig.projectId}</span>.
          </p>
        </div>

        {/* Runtime & Database Specs */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#e2e4e1] bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#181a18]">
            <Database className="h-4 w-4 text-[#2d4a3e]" />
            <span>Active Database & Graphics Runtime</span>
          </div>
          <dl className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[#6a706b]">Firebase Project</dt>
              <dd className="font-mono text-[#181a18]">{firebaseConfig.projectId}</dd>
            </div>
            <div>
              <dt className="text-[#6a706b]">Firestore Database</dt>
              <dd className="truncate font-mono text-[11px] text-[#181a18]">
                {firebaseConfig.firestoreDatabaseId}
              </dd>
            </div>
            <div>
              <dt className="text-[#6a706b]">Graphics Acceleration</dt>
              <dd className="text-[#181a18]">
                {webglSupported ? 'WebGL GLSL Active' : 'Canvas 2D Fallback'}
              </dd>
            </div>
            <div>
              <dt className="text-[#6a706b]">Materials / Noise Kernels</dt>
              <dd className="font-mono tabular-nums text-[#181a18]">
                {MATERIALS.length} materials · {NOISE_ALGORITHMS.length} algorithms
              </dd>
            </div>
          </dl>
          <div className="border-t border-[#eceee9] pt-3">
            <h3 className="mb-2 text-xs font-semibold text-[#181a18]">
              Active Firestore Protections
            </h3>
            <ul className="flex flex-col gap-1.5">
              {SECURITY_GATES.map((gate) => (
                <li key={gate} className="flex items-start gap-2 text-[11px] text-[#474d48]">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2d4a3e]" />
                  <span>{gate}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* System Software Modules */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#e2e4e1] bg-white p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#181a18]">
          <Layers className="h-4 w-4 text-[#2d4a3e]" />
          <span>System Software Inventory</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e8eae7] text-[#595f5a]">
              <tr>
                <th className="py-2 pr-4 font-medium">Module</th>
                <th className="py-2 pr-4 font-medium">Source Path</th>
                <th className="py-2 font-medium">Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1ee]">
              {SYSTEM_MODULES.map((mod) => (
                <tr key={mod.name}>
                  <td className="py-2.5 pr-4 font-medium text-[#181a18] whitespace-nowrap">
                    {mod.name}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-[#595f5a] whitespace-nowrap">
                    {mod.path}
                  </td>
                  <td className="py-2.5 text-[#474d48]">{mod.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Database Collections */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#e2e4e1] bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#181a18]">
            <Database className="h-4 w-4 text-[#2d4a3e]" />
            <span>Latest Firestore Database Schema</span>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#595f5a]">
            {topics.length} topics · {textures.length} textures · {admins.length} co-admins
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e8eae7] text-[#595f5a]">
              <tr>
                <th className="py-2 pr-4 font-medium">Collection Path</th>
                <th className="py-2 pr-4 font-medium">Access Rule</th>
                <th className="py-2 font-medium">Fields</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1ee]">
              {DATABASE_COLLECTIONS.map((col) => (
                <tr key={col.path}>
                  <td className="py-2.5 pr-4 font-mono text-[11px] font-medium text-[#181a18] whitespace-nowrap">
                    {col.path}
                  </td>
                  <td className="py-2.5 pr-4 text-[#2d4a3e] whitespace-nowrap">
                    {col.access}
                  </td>
                  <td className="py-2.5 font-mono text-[11px] text-[#555b56]">
                    {col.fields}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Co-Developer Access */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#e2e4e1] bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#181a18]">
            Co-Developer / Instructor Access
          </h2>
          <span className="font-mono text-xs tabular-nums text-[#595f5a]">
            {admins.length} added
          </span>
        </div>

        <form onSubmit={handleAddAdmin} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={newAdminUid}
            onChange={(e) => setNewAdminUid(e.target.value)}
            placeholder="Firebase User UID"
            className="min-w-[200px] flex-1 rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 font-mono text-xs text-[#181a18]"
            required
          />
          <input
            type="text"
            value={newAdminNote}
            onChange={(e) => setNewAdminNote(e.target.value)}
            placeholder="Role note (optional)"
            maxLength={120}
            className="min-w-[160px] flex-1 rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-xs text-[#181a18]"
          />
          <button
            type="submit"
            disabled={addingAdmin}
            className="inline-flex items-center gap-1 rounded-lg bg-[#2d4a3e] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#223930] disabled:opacity-60 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Grant Access</span>
          </button>
        </form>
        {adminError && <p className="text-xs text-[#9f2d2d]">{adminError}</p>}

        {admins.length > 0 && (
          <div className="flex flex-col divide-y divide-[#eceee9] rounded-lg border border-[#e8eae7]">
            {admins.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-mono text-[#181a18]">{a.uid}</span>
                  {a.note && <span className="text-[11px] text-[#595f5a]">{a.note}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveAdmin(a.id)}
                  className="inline-flex items-center gap-1 text-[#6a706b] hover:text-[#9f2d2d]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Revoke</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Classroom Moderation & Saved Recipes */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-xl border border-[#e2e4e1] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#181a18]">Art Class Topics</h2>
            <span className="font-mono text-xs tabular-nums text-[#595f5a]">
              {topics.length}
            </span>
          </div>
          {topics.length === 0 ? (
            <p className="text-xs text-[#6a706b]">No class topics published yet.</p>
          ) : (
            <div className="flex flex-col divide-y divide-[#eceee9]">
              {topics.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium text-[#181a18]">{t.title}</span>
                    <span className="text-[11px] text-[#595f5a]">
                      {t.category} · {MATERIAL_MAP[t.materialRef]?.name} · {t.authorName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTopic(t.id)}
                    className="text-[#6a706b] hover:text-[#9f2d2d]"
                    title="Delete topic"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-[#e2e4e1] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#181a18]">Saved Texture Recipes</h2>
            <span className="font-mono text-xs tabular-nums text-[#595f5a]">
              {textures.length}
            </span>
          </div>
          {textures.length === 0 ? (
            <p className="text-xs text-[#6a706b]">No saved recipes found.</p>
          ) : (
            <div className="flex flex-col divide-y divide-[#eceee9]">
              {textures.map((tex) => (
                <div key={tex.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium text-[#181a18]">{tex.title}</span>
                    <span className="text-[11px] text-[#595f5a]">
                      {MATERIAL_MAP[tex.material]?.name} · {tex.ownerName} · {tex.visibility} · #
                      {tex.seed}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTexture(tex.id)}
                    className="text-[#6a706b] hover:text-[#9f2d2d]"
                    title="Delete recipe"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
