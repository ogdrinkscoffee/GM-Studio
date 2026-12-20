import React from 'react';

export interface BoardWorkspaceLayoutProps {
  /** Optional compact top strip (header / tier selector / notices) pinned above the columns */
  header?: React.ReactNode;
  /** Primary board stage (centered inside flex-1 min-h-0 on desktop) */
  boardStage: React.ReactNode;
  /** Right studio rail (internally scrollable on desktop) */
  rail: React.ReactNode;
  /** Optional pinned footer inside the right rail */
  railFooter?: React.ReactNode;
  /** Optional class override for outer workspace container */
  className?: string;
  /** Optional class override for right rail width */
  railWidthClassName?: string;
  /** Optional inline style */
  style?: React.CSSProperties;
}

/**
 * Shared viewport-locked desktop board workspace shell:
 * - On desktop (>=768px / >=1024px): fills available height (`flex-1 min-h-0 overflow-hidden`)
 *   so the outer window never scrolls; the board centers cleanly and the right rail scrolls internally.
 * - On narrow/mobile viewports: stacks gracefully and scrolls naturally.
 */
export const BoardWorkspaceLayout: React.FC<BoardWorkspaceLayoutProps> = ({
  header,
  boardStage,
  rail,
  railFooter,
  className = '',
  railWidthClassName = 'lg:w-[360px] xl:w-[392px]',
  style
}) => {
  return (
    <div
      className={`gm-stage flex-1 min-h-0 flex flex-col w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 py-2 gap-2 overflow-y-auto md:overflow-hidden ${className}`}
      style={style}
    >
      {header && <div className="shrink-0 min-w-0">{header}</div>}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-stretch gap-3 lg:gap-5 overflow-visible md:overflow-hidden">
        <section className="flex-1 min-w-0 min-h-0 flex flex-col items-center justify-center gap-2 overflow-visible md:overflow-hidden">
          {boardStage}
        </section>

        <aside
          className={`w-full ${railWidthClassName} shrink-0 min-h-0 flex flex-col gap-2 overflow-visible md:overflow-hidden`}
        >
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-visible md:overflow-y-auto md:pr-1">
            {rail}
          </div>
          {railFooter && <div className="shrink-0">{railFooter}</div>}
        </aside>
      </div>
    </div>
  );
};

export default BoardWorkspaceLayout;
