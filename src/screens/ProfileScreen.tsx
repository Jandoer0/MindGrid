import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useDialogFocus } from '../app/useDialogFocus';
import { useProfile } from '../app/profile';
import { daysUntilExpiry, NICK_MAX_LENGTH } from '../core/identity';
import { formatDate } from '../app/format';
import { Icon } from '../components/Icons';
import { SectionTabs } from '../components/SectionTabs';
import { PersonalStats } from '../components/PersonalStats';
import { registry } from '../puzzles/registry';

const PROFILE_SECTIONS = [
  { id: 'profile', title: 'Аккаунт' },
  { id: 'stats', title: 'Моя статистика' },
] as const;

type ProfileSection = (typeof PROFILE_SECTIONS)[number]['id'];

export function ProfileScreen() {
  const { profile, link, updateNick, startFresh } = useProfile();
  const games = registry.list().map((runtime) => ({
    type: runtime.meta.puzzleType,
    title: runtime.meta.title,
    difficulties: runtime.meta.difficulties,
    difficultyLabels: runtime.meta.difficultyLabels,
  }));
  const [active, setActive] = useState(games[0]?.type ?? '');
  const [section, setSection] = useState<ProfileSection>('profile');
  const current = games.find((game) => game.type === active) ?? games[0];
  const [nick, setNick] = useState(profile.nick);
  const [nickError, setNickError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmFresh, setConfirmFresh] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);
  useDialogFocus(confirmRef, () => setConfirmFresh(false));

  // Ник мог прийти с сервера при сверке профиля.
  useEffect(() => {
    setNick(profile.nick);
  }, [profile.nick]);

  const submitNick = async (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    const error = await updateNick(nick);
    setNickError(error);
    if (!error) {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2400);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const daysLeft = daysUntilExpiry(profile.lastSeenAt);

  return (
    <div className="screen profile">
      <header className="screen-header">
        <h1>Профиль</h1>
        <p>Один пользователь — одна ссылка</p>
      </header>

      <SectionTabs
        tabs={PROFILE_SECTIONS}
        active={section}
        onChange={setSection}
        label="Раздел профиля"
      />

      {section === 'profile' ? (
        <>
          <section className="settings-group">
            <h2>Ник</h2>
            <form className="field" onSubmit={(event) => void submitNick(event)}>
              <label className="field-label" htmlFor="nick">
                Как вас показывать в рейтинге
              </label>
              <div className="field-row">
                <input
                  id="nick"
                  className="text-input"
                  value={nick}
                  onChange={(event) => {
                    setNick(event.target.value);
                    setNickError(null);
                  }}
                  maxLength={NICK_MAX_LENGTH}
                  autoComplete="nickname"
                  spellCheck={false}
                />
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={nick.trim() === profile.nick}
                >
                  Сохранить
                </button>
              </div>
              {nickError ? (
                <p className="field-hint field-hint--error" role="alert">
                  {nickError}
                </p>
              ) : saved ? (
                <p className="field-hint field-hint--ok" role="status">
                  Ник сохранён
                </p>
              ) : (
                <p className="field-hint">2–20 символов. Виден другим игрокам в рейтинге.</p>
              )}
            </form>
          </section>

          <section className="settings-group">
            <h2>Ссылка пользователя</h2>
            <p className="settings-text">
              Адрес с этим кодом и есть ваш аккаунт. Откройте его на другом устройстве —
              попадёте в свой профиль со статистикой и рейтингом.
            </p>
            <div className="link-box">
              <span className="link-value">{link}</span>
              <button
                type="button"
                className="button button--small button--ghost"
                onClick={() => void copyLink()}
              >
                {copied ? <Icon name="check" size={16} /> : null}
                {copied ? 'Скопировано' : 'Копировать'}
              </button>
            </div>
            <p className="field-hint">
              Профиль создан {formatDate(profile.createdAt)}. Ссылка сохраняется на устройстве
              вместе с приложением.
            </p>
          </section>

          <section className="settings-group">
            <h2>Хранение</h2>
            <p className="settings-text">
              Если не заходить {daysLeft > 0 ? `${daysLeft} дн.` : 'дольше 90 дней'}, аккаунт
              удалится целиком: партии, статистика и место в рейтинге. Отсчёт идёт от последнего
              визита, сейчас это {formatDate(profile.lastSeenAt)}.
            </p>
            {confirmFresh ? (
              <div
                ref={confirmRef}
                className="replace-confirm"
                role="alertdialog"
                aria-modal="true"
                aria-label="Новый профиль"
              >
                <p>Текущий профиль и вся его статистика на этом устройстве будут удалены.</p>
                <div className="replace-actions">
                  <button
                    type="button"
                    className="button button--small button--primary"
                    onClick={() => void startFresh()}
                  >
                    Начать с чистого профиля
                  </button>
                  <button
                    type="button"
                    className="button button--small button--ghost"
                    onClick={() => setConfirmFresh(false)}
                  >
                    Отмена
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="button button--ghost button--wide"
                onClick={() => setConfirmFresh(true)}
              >
                Новый профиль
              </button>
            )}
          </section>
        </>
      ) : (
        <section className="profile-stats">
          <p className="settings-text">
            Партии на этом устройстве по каждой игре. Общий зачёт — в разделе «Статистика».
          </p>
          <SectionTabs
            tabs={games.map((game) => ({ id: game.type, title: game.title }))}
            active={current?.type ?? ''}
            onChange={setActive}
            label="Игра для личной статистики"
          />
          {current ? (
            <PersonalStats
              key={current.type}
              puzzleType={current.type}
              title={current.title}
              difficulties={current.difficulties}
              difficultyLabels={current.difficultyLabels}
            />
          ) : null}
        </section>
      )}
    </div>
  );
}
