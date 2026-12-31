// 자사 제품 명판. 제품명을 넣은 항목에만 나온다
import { game } from '../game/game';
import { products } from '../game/products';

/** plain: 버튼 안처럼 다시 누를 수 없는 자리에 쓴다 */
export function Own({ id, plain }: { id: string | undefined; plain?: boolean }) {
  const p = products.of(id);
  if (!p || !id) return null;
  return plain ? (
    <span class="own">{p.name}</span>
  ) : (
    <button type="button" class="own" data-tip={p.note || '포트폴리오에서 보기'} onClick={() => game.openItem(id)}>
      {p.name}
    </button>
  );
}
