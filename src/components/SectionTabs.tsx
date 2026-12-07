interface SectionTab<Id extends string> {
  readonly id: Id;
  readonly title: string;
}

interface SectionTabsProps<Id extends string> {
  readonly tabs: readonly SectionTab<Id>[];
  readonly active: Id;
  readonly onChange: (id: Id) => void;
  readonly label: string;
}

/**
 * Переключатель разделов: один и тот же вид в «Статистике», «Профиле» и внутри
 * профиля. Это группа кнопок с `aria-pressed`, а не tablist: панель
 * переключает содержимое ниже, отдельных tabpanel нет.
 */
export function SectionTabs<Id extends string>({
  tabs,
  active,
  onChange,
  label,
}: SectionTabsProps<Id>) {
  return (
    <div className="game-tabs" role="group" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`game-tab${tab.id === active ? ' is-active' : ''}`}
          aria-pressed={tab.id === active}
          onClick={() => onChange(tab.id)}
        >
          {tab.title}
        </button>
      ))}
    </div>
  );
}
