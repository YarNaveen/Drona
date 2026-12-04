import { ChevronDown } from 'lucide-react';
import { navigate } from '../lib/router';

export function Breadcrumb({ items, count }: { items: { label: string; path?: string; menu?: boolean }[]; count?: number }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {items.map((item, i) => (
        <span key={item.label} className="crumb">
          {i > 0 && <span className="crumb-sep">/</span>}
          {item.path ? (
            <button className="crumb-link" onClick={() => navigate(item.path!)}>
              {item.label}
              {item.menu && <ChevronDown size={16} />}
            </button>
          ) : (
            <span className="crumb-current" aria-current="page">
              {item.label}
            </span>
          )}
        </span>
      ))}
      {count !== undefined && <span className="count-pill">{count}</span>}
    </nav>
  );
}
