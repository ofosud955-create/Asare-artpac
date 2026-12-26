import React, { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, Camera, LogOut, Palette, Trash2, X } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { STUDIO_FOCUS_OPTIONS, StudioFocus, useAuth } from '../lib/authContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  MATERIAL_MAP,
  MaterialId,
  NOISE_ALGORITHM_MAP,
  NoiseAlgorithm,
  TextureParams,
} from '../lib/materials';

interface SavedTextureDoc {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  material: MaterialId;
  noiseType?: NoiseAlgorithm;
  noiseIntensity?: number;
  influence: number;
  scale: number;
  warp: number;
  relief: number;
  octaves: number;
  lightAngle: number;
  seed: number;
  visibility: 'private' | 'class';
}

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  currentParams: TextureParams;
  sketchCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onLoadTexture: (params: Partial<TextureParams>) => void;
  onOpenDeveloper: () => void;
  onOpenIconMaker: () => void;
  onOpenSettings: () => void;
}

function cropToSquareDataUrl(source: HTMLImageElement | HTMLCanvasElement, size = 192): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const side = Math.min(sw, sh);
  const sx = (sw - side) / 2;
  const sy = (sh - side) / 2;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.86);
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  onClose,
  currentParams,
  sketchCanvasRef,
  onLoadTexture,
  onOpenDeveloper,
  onOpenIconMaker,
  onOpenSettings,
}) => {
  const {
    user,
    profile,
    avatarSrc,
    isDeveloper,
    isSigningIn,
    authError,
    signInWithGoogle,
    signOut,
    saveProfile,
    setLocalAvatar,
  } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [studioFocus, setStudioFocus] = useState<StudioFocus>('Mixed Studies');
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [savedTextures, setSavedTextures] = useState<SavedTextureDoc[]>([]);
  const [recipeTitle, setRecipeTitle] = useState('');
  const [recipeVisibility, setRecipeVisibility] = useState<'private' | 'class'>('class');
  const [isSavingRecipe, setIsSavingRecipe] = useState(false);
  const [loadingTextures, setLoadingTextures] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setBio(profile.bio || '');
      setPhotoUrlInput(profile.photoUrl || '');
      setStudioFocus(profile.studioFocus);
    }
    setPhotoError(null);
    setProfileStatus(null);
  }, [profile, open]);

  useEffect(() => {
    if (!open || !user) return;
    const loadMyTextures = async () => {
      setLoadingTextures(true);
      try {
        const q = query(
          collection(db, 'savedTextures'),
          where('ownerId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(24),
        );
        const snap = await getDocs(q);
        setSavedTextures(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: data.ownerId,
              ownerName: data.ownerName,
              title: data.title,
              material: data.material as MaterialId,
              noiseType: (data.noiseType as NoiseAlgorithm | undefined) || 'perlin',
              noiseIntensity:
                typeof data.noiseIntensity === 'number' ? data.noiseIntensity : 78,
              influence: data.influence,
              scale: data.scale,
              warp: data.warp,
              relief: data.relief,
              octaves: data.octaves,
              lightAngle: data.lightAngle,
              seed: data.seed,
              visibility: data.visibility as 'private' | 'class',
            };
          }),
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'savedTextures');
      } finally {
        setLoadingTextures(false);
      }
    };
    void loadMyTextures();
  }, [open, user]);

  if (!open) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    setPhotoError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const cropped = cropToSquareDataUrl(img, 192);
        if (cropped) {
          setLocalAvatar(cropped);
          setProfileStatus('Profile picture updated on this device.');
        }
      };
      img.onerror = () => setPhotoError('Could not read that image.');
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUseSketchAsAvatar = () => {
    const canvas = sketchCanvasRef.current;
    if (!canvas) return;
    setPhotoError(null);
    const cropped = cropToSquareDataUrl(canvas, 192);
    if (cropped) {
      setLocalAvatar(cropped);
      setProfileStatus('Using your current sketch as your profile picture.');
    }
  };

  const handleUseGooglePhoto = () => {
    if (!user?.photoURL) return;
    setLocalAvatar(null);
    setPhotoUrlInput(user.photoURL);
    setProfileStatus('Switched to your Google account photo. Click Save Profile to sync.');
  };

  const handleRemovePhoto = () => {
    setLocalAvatar(null);
    setPhotoUrlInput('');
    setProfileStatus('Picture cleared. Click Save Profile to apply.');
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = photoUrlInput.trim();
    if (cleanedUrl && !cleanedUrl.startsWith('https://')) {
      setPhotoError('Image URL must start with https://');
      return;
    }
    setPhotoError(null);
    setIsSavingProfile(true);
    setProfileStatus(null);
    try {
      await saveProfile({
        displayName,
        bio,
        studioFocus,
        photoUrl: cleanedUrl,
      });
      setProfileStatus('Profile saved.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSaveCurrentTexture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const title = recipeTitle.trim().slice(0, 80);
    if (title.length < 2) return;

    setIsSavingRecipe(true);
    try {
      const docData = {
        ownerId: user.uid,
        ownerName: (profile?.displayName || user.displayName || 'Artist').slice(0, 60),
        title,
        material: currentParams.material,
        noiseType: currentParams.noiseType,
        noiseIntensity: Math.min(100, Math.max(0, currentParams.noiseIntensity)),
        influence: Math.min(100, Math.max(0, currentParams.influence)),
        scale: Math.min(16, Math.max(1, currentParams.scale)),
        warp: Math.min(100, Math.max(0, currentParams.warp)),
        relief: Math.min(100, Math.max(0, currentParams.relief)),
        octaves: Math.min(6, Math.max(1, Math.round(currentParams.octaves))),
        lightAngle: Math.min(360, Math.max(0, currentParams.lightAngle)),
        seed: Math.min(9999, Math.max(1, Math.round(currentParams.seed))),
        visibility: recipeVisibility,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'savedTextures'), docData);
      setSavedTextures((prev) => [
        {
          id: ref.id,
          ownerId: docData.ownerId,
          ownerName: docData.ownerName,
          title: docData.title,
          material: docData.material,
          noiseType: docData.noiseType,
          noiseIntensity: docData.noiseIntensity,
          influence: docData.influence,
          scale: docData.scale,
          warp: docData.warp,
          relief: docData.relief,
          octaves: docData.octaves,
          lightAngle: docData.lightAngle,
          seed: docData.seed,
          visibility: docData.visibility,
        },
        ...prev,
      ]);
      setRecipeTitle('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'savedTextures');
    } finally {
      setIsSavingRecipe(false);
    }
  };

  const handleDeleteTexture = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'savedTextures', id));
      setSavedTextures((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `savedTextures/${id}`);
    }
  };

  const initials = (displayName || user?.displayName || 'A')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181a18]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#d8dbd7] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e8eae7] px-6 py-4">
          <h2
            className="text-lg font-semibold text-[#181a18]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {user ? 'Artist Account' : 'Create or Sign In'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="rounded-md p-1.5 text-[#595f5a] hover:bg-[#f2f3f1] hover:text-[#181a18]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-6">
          {!user ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm leading-relaxed text-[#555b56]">
                Sign in with Google to create your asare-artpac artist profile, add a profile picture,
                save your procedural texture recipes, and join the live art class conversation.
              </p>

              {authError && (
                <p className="rounded-lg bg-[#fdf2f2] px-3 py-2 text-xs text-[#9f2d2d]">
                  {authError}
                </p>
              )}

              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="w-full rounded-lg bg-[#2d4a3e] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#223930] disabled:opacity-60"
              >
                {isSigningIn ? 'Signing in...' : 'Continue with Google'}
              </button>
            </div>
          ) : (
            <>
              {/* Profile Picture Section */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-4">
                  <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#d8dbd7] bg-[#f0f2ef] text-lg font-semibold text-[#2d4a3e]">
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt="Your artist profile picture"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2d4a3e] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#223930]"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Upload Picture</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleUseSketchAsAvatar}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3 py-1.5 text-xs font-medium text-[#181a18] hover:bg-[#f2f3f1]"
                      >
                        <Palette className="h-3.5 w-3.5" />
                        <span>Use My Sketch</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#595f5a]">
                      {user.photoURL && (
                        <button
                          type="button"
                          onClick={handleUseGooglePhoto}
                          className="font-medium text-[#2d4a3e] hover:underline underline-offset-4"
                        >
                          Use Google Photo
                        </button>
                      )}
                      {avatarSrc && (
                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          className="hover:text-[#9f2d2d] hover:underline underline-offset-4"
                        >
                          Remove picture
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </div>

                {photoError && <p className="text-xs text-[#9f2d2d]">{photoError}</p>}
              </div>

              {/* Profile Form */}
              <form onSubmit={handleProfileSubmit} className="flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#181a18]">Artist Profile</h3>
                  <span className="text-xs text-[#6a706b]">{user.email}</span>
                </div>

                <label className="flex flex-col gap-1 text-xs font-medium text-[#2d322e]">
                  Display Name
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    minLength={2}
                    maxLength={60}
                    required
                    className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-sm font-normal text-[#181a18]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium text-[#2d322e]">
                  Picture Image URL (optional, syncs across devices)
                  <input
                    type="url"
                    value={photoUrlInput}
                    onChange={(e) => {
                      setPhotoUrlInput(e.target.value);
                      setLocalAvatar(null);
                    }}
                    maxLength={500}
                    placeholder="https://example.com/my-avatar.jpg"
                    className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-xs font-normal text-[#181a18] placeholder:text-[#8b918c]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium text-[#2d322e]">
                  Studio Focus
                  <select
                    value={studioFocus}
                    onChange={(e) => setStudioFocus(e.target.value as StudioFocus)}
                    className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-sm font-normal text-[#181a18]"
                  >
                    {STUDIO_FOCUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium text-[#2d322e]">
                  Short Bio
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={240}
                    rows={2}
                    placeholder="What kinds of sketches or natural textures are you exploring?"
                    className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-sm font-normal text-[#181a18] placeholder:text-[#8b918c]"
                  />
                </label>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-[#2d4a3e]">{profileStatus || ''}</span>
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="rounded-lg bg-[#2d4a3e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#223930] disabled:opacity-60"
                  >
                    {isSavingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>

              <hr className="border-[#eceee9]" />

              {/* Save current studio texture */}
              <form onSubmit={handleSaveCurrentTexture} className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-[#181a18]">
                  Save Current Texture Recipe
                </h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={recipeTitle}
                    onChange={(e) => setRecipeTitle(e.target.value)}
                    minLength={2}
                    maxLength={80}
                    required
                    placeholder={`e.g., ${MATERIAL_MAP[currentParams.material].name} Study`}
                    className="min-w-[180px] flex-1 rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-3 py-2 text-xs text-[#181a18]"
                  />
                  <select
                    value={recipeVisibility}
                    onChange={(e) =>
                      setRecipeVisibility(e.target.value as 'private' | 'class')
                    }
                    className="rounded-lg border border-[#d8dbd7] bg-[#fafbfa] px-2.5 py-2 text-xs text-[#181a18]"
                  >
                    <option value="class">Share with Class</option>
                    <option value="private">Private</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isSavingRecipe}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2d4a3e] bg-white px-3 py-2 text-xs font-semibold text-[#2d4a3e] hover:bg-[#f2f5f3] disabled:opacity-60"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </form>

              {/* Saved recipes list */}
              <div className="flex flex-col gap-2.5">
                <h3 className="text-sm font-semibold text-[#181a18]">Saved Textures</h3>
                {loadingTextures ? (
                  <p className="text-xs text-[#6a706b]">Loading saved recipes...</p>
                ) : savedTextures.length === 0 ? (
                  <p className="text-xs text-[#6a706b]">
                    No saved textures yet. Save your active settings above.
                  </p>
                ) : (
                  <div className="flex flex-col divide-y divide-[#eceee9] rounded-lg border border-[#e2e4e1]">
                    {savedTextures.map((tex) => {
                      const mat = MATERIAL_MAP[tex.material];
                      const noiseLabel =
                        NOISE_ALGORITHM_MAP[tex.noiseType || 'perlin']?.label || 'Perlin';
                      return (
                        <div
                          key={tex.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="truncate text-xs font-semibold text-[#181a18]">
                              {tex.title}
                            </span>
                            <span className="text-[11px] text-[#595f5a]">
                              {mat.name} · {noiseLabel} · {tex.scale.toFixed(1)}x ·{' '}
                              {tex.noiseIntensity ?? 78}%
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onLoadTexture({
                                  material: tex.material,
                                  noiseType: tex.noiseType || 'perlin',
                                  noiseIntensity: tex.noiseIntensity ?? 78,
                                  influence: tex.influence,
                                  scale: tex.scale,
                                  warp: tex.warp,
                                  relief: tex.relief,
                                  octaves: tex.octaves,
                                  lightAngle: tex.lightAngle,
                                  seed: tex.seed,
                                });
                                onClose();
                              }}
                              className="text-xs font-medium text-[#2d4a3e] hover:underline underline-offset-4"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTexture(tex.id)}
                              className="text-[#6a706b] hover:text-[#9f2d2d]"
                              title="Delete saved texture"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eceee9] pt-4">
                <div className="flex items-center gap-2">
                  {isDeveloper && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDeveloper();
                      }}
                      className="rounded-lg border border-[#2d4a3e] bg-[#f2f5f3] px-3 py-2 text-xs font-semibold text-[#2d4a3e] hover:bg-[#e5ede8]"
                    >
                      Developer Console
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenIconMaker();
                    }}
                    className="rounded-lg border border-[#d8dbd7] bg-white px-3 py-2 text-xs font-medium text-[#181a18] hover:bg-[#f2f3f1]"
                  >
                    App Icon
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="rounded-lg border border-[#d8dbd7] bg-white px-3 py-2 text-xs font-medium text-[#181a18] hover:bg-[#f2f3f1]"
                  >
                    Settings
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] px-3.5 py-2 text-xs font-medium text-[#474d48] hover:bg-[#f2f3f1]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
