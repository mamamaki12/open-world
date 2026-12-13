// 画質（高・中・低）を選ぶボタン。操作設定（☰ メニュー →「設定」）に置く
import { GRAPHICS_LABEL, useGraphics } from '../state/graphics';
import type { GraphicsQuality } from '../state/graphics';

const ORDER: GraphicsQuality[] = ['high', 'medium', 'low'];

export function GraphicsPicker({ compact = false }: { compact?: boolean }) {
  const quality = useGraphics((s) => s.quality);
  const setQuality = useGraphics((s) => s.setQuality);
  const auto = useGraphics((s) => s.auto);
  const setAuto = useGraphics((s) => s.setAuto);
  return (
    <div
      className={`graphics-picker${compact ? ' compact' : ''}`}
      role="radiogroup"
      aria-label="画質"
    >
      {compact && <span className="graphics-picker-label">画質</span>}
      <button
        type="button"
        role="radio"
        aria-checked={auto}
        className={auto ? 'on' : ''}
        title="重いときは自動で下げる"
        onClick={setAuto}
      >
        {auto ? `自動(${GRAPHICS_LABEL[quality]})` : '自動'}
      </button>
      {ORDER.map((q) => (
        <button
          key={q}
          type="button"
          role="radio"
          aria-checked={!auto && quality === q}
          className={!auto && quality === q ? 'on' : ''}
          onClick={() => setQuality(q)}
        >
          {GRAPHICS_LABEL[q]}
        </button>
      ))}
    </div>
  );
}
