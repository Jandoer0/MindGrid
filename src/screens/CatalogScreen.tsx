import type { PuzzleRegistry } from '../core/registry';
import { Icon } from '../components/Icons';

interface CatalogScreenProps {
  readonly registry: PuzzleRegistry;
  readonly onOpen: (puzzleType: string) => void;
}

export function CatalogScreen({ registry, onOpen }: CatalogScreenProps) {
  return (
    <div className="screen catalog">
      <header className="brand">
        <a className="brand-link" href="/">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="brand-text">
            <h1 className="brand-title">MindGrid</h1>
            <span className="brand-tagline">Тихие головоломки для внимательного ума</span>
          </span>
        </a>
      </header>

      <div className="game-tiles">
        {registry.list().map((runtime) => {
          const Preview = runtime.Preview;
          return (
            <button
              key={runtime.meta.puzzleType}
              type="button"
              className="game-tile"
              onClick={() => onOpen(runtime.meta.puzzleType)}
              aria-label={`${runtime.meta.title}: выбрать сложность`}
            >
              <span className="game-tile-art" aria-hidden="true">
                {Preview ? <Preview /> : null}
              </span>
              <span className="game-tile-foot">
                <span className="game-tile-title">{runtime.meta.title}</span>
                <span className="game-tile-arrow" aria-hidden="true">
                  <Icon name="chevron" size={18} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
