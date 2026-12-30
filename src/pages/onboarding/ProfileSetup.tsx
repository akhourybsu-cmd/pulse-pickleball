import { useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Camera, LockKeyhole, UserRound } from 'lucide-react';
import { useAuthState, type AuthProfile } from '@/hooks/useAuthState';
import { getStateCode, US_STATE_CODES, US_STATE_OPTIONS } from '@/lib/us-states';
import { IMAGE_FILE_ACCEPT } from '@/lib/images/prepareImageUpload';
import { useSetupPhoto } from '@/components/onboarding/useSetupPhoto';
import { OnboardingLayout, SetupError, SetupSubmit } from '@/components/onboarding/OnboardingLayout';
import { steps, usePlayerSetup } from '@/components/onboarding/usePlayerSetup';
import { Input } from '@/components/ui/input';

function region(value: string) {
  return US_STATE_CODES.includes(value.toUpperCase()) ? value.toUpperCase() : getStateCode(value);
}

export default function ProfileSetup() {
  const { profile, user } = useAuthState();
  return profile && user && <ProfileForm key={user.id} user={user} profile={profile} />;
}

function ProfileForm({ profile, user }: { profile: AuthProfile; user: User }) {
  const { busy, error, save } = usePlayerSetup();
  const photo = useSetupPhoto(user.id);
  const [draft, setDraft] = useState<
    Partial<Record<'first' | 'last' | 'display' | 'town' | 'state', string>>
  >({});
  const [confirmed, setConfirmed] = useState('');
  const meta = (key: string) =>
    typeof user.user_metadata?.[key] === 'string' ? (user.user_metadata[key].trim() as string) : '';
  const first = draft.first ?? profile.first_name ?? (meta('given_name') || meta('first_name'));
  const last = draft.last ?? profile.last_name ?? (meta('family_name') || meta('last_name'));
  const name = first.trim() + ' ' + last.trim();
  const display =
    draft.display ??
    (profile.display_name || (profile.full_name !== 'Player' && profile.full_name) || name.trim());
  const town = draft.town ?? profile.town ?? '';
  const state = draft.state ?? region(profile.state || '') ?? region(meta('state')) ?? '';
  const dirty = !!(Object.keys(draft).length || photo.upload || confirmed);
  const locked = profile.name_locked;
  const pending = busy || photo.preparing;
  const avatar = photo.preview || profile.avatar_url;
  const field = 'mt-1 h-11 rounded-xl font-normal';
  return (
    <OnboardingLayout
      profile={profile}
      step={0}
      title="Your player profile"
      detail="Help your partners recognize you on a roster or find you after a game."
      busy={pending}
      dirty={dirty}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (pending) return;
          void save(
            steps[1].to,
            {
              ...(!locked && {
                first_name: first.trim(),
                last_name: last.trim(),
                full_name: name,
                name_locked: true,
              }),
              ...(display.trim() !== profile.display_name && { display_name: display.trim() }),
              ...(state !== profile.state && { state }),
              ...((town.trim() || null) !== profile.town && { town: town.trim() || null }),
            },
            photo.upload
          );
        }}
      >
        <fieldset disabled={pending} className="min-w-0 space-y-4 text-sm font-semibold">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-muted-foreground ring-2 ring-primary/50 ring-offset-2 ring-offset-card">
              {avatar ? (
                <img src={avatar} alt="Profile preview" className="h-full w-full object-cover" />
              ) : (
                <UserRound aria-hidden size={28} />
              )}
            </div>
            <div>
              <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg focus-within:ring-2 focus-within:ring-ring">
                <Camera aria-hidden size={17} />
                {photo.preparing ? 'Preparing…' : avatar ? 'Change photo' : 'Add photo'}
                <input
                  type="file"
                  className="sr-only"
                  accept={IMAGE_FILE_ACCEPT}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void photo.choose(file);
                    e.target.value = '';
                  }}
                />
              </label>
              {photo.upload ? (
                <div className="flex flex-wrap gap-x-4 text-xs">
                  <button type="button" className="min-h-10 underline" onClick={photo.toggleFit}>
                    {photo.fit === 'contain' ? 'Fill frame' : 'Fit photo'}
                  </button>
                  <button type="button" className="min-h-10 underline" onClick={() => photo.choose()}>
                    Undo photo
                  </button>
                </div>
              ) : (
                <p className="text-xs font-normal text-muted-foreground">Optional · 320 × 320 px or larger</p>
              )}
            </div>
          </div>
          <SetupError message={photo.error} />
          {locked ? (
            <p className="flex items-center gap-2 break-words text-sm font-normal text-muted-foreground">
              <LockKeyhole size={15} className="shrink-0" aria-hidden />
              <span className="min-w-0">
                League name · <strong className="text-foreground">{profile.full_name}</strong>
              </span>
            </p>
          ) : (
            <>
              <div className="grid gap-3 min-[380px]:grid-cols-2">
                <label>
                  First name
                  <Input
                    className={field}
                    autoComplete="given-name"
                    value={first}
                    onChange={(e) => {
                      setDraft({ ...draft, first: e.target.value });
                      setConfirmed('');
                    }}
                    required
                    pattern=".*\S.*"
                    maxLength={50}
                  />
                </label>
                <label>
                  Last name
                  <Input
                    className={field}
                    autoComplete="family-name"
                    value={last}
                    onChange={(e) => {
                      setDraft({ ...draft, last: e.target.value });
                      setConfirmed('');
                    }}
                    required
                    pattern=".*\S.*"
                    maxLength={50}
                  />
                </label>
              </div>
              <label className="flex cursor-pointer items-start gap-3 font-normal">
                <input
                  className="mt-0.5 h-5 w-5 shrink-0 accent-amber-500"
                  type="checkbox"
                  required
                  checked={confirmed === name}
                  onChange={(e) => setConfirmed(e.target.checked ? name : '')}
                />
                <span>
                  I confirm my first and last names for leagues. <strong>Saving locks these names.</strong>
                </span>
              </label>
            </>
          )}
          <label className="block">
            Display name
            <Input
              autoComplete="nickname"
              className={field}
              value={display}
              maxLength={100}
              required
              pattern=".*\S.*"
              onChange={(e) => setDraft({ ...draft, display: e.target.value })}
            />
          </label>
          <div className="grid gap-3 min-[420px]:grid-cols-2">
            <label>
              US state
              <select
                required
                autoComplete="address-level1"
                value={state}
                onChange={(e) => setDraft({ ...draft, state: e.target.value })}
                className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-input bg-background px-2 text-base font-normal md:text-sm"
              >
                <option value="">Select state</option>
                {US_STATE_OPTIONS.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Town <span className="font-normal text-muted-foreground">(optional)</span>
              <Input
                className={field}
                value={town}
                autoComplete="address-level2"
                maxLength={100}
                onChange={(e) => setDraft({ ...draft, town: e.target.value })}
              />
            </label>
          </div>
          <p className="text-xs font-normal leading-relaxed text-muted-foreground">
            Other players can see your display name and location. You can edit both in Profile.
          </p>
        </fieldset>
        <SetupError message={error} />
        <SetupSubmit label="Save and continue" busy={pending} />
      </form>
    </OnboardingLayout>
  );
}
