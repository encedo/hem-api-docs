import React, {type ComponentType, type ReactNode, type SVGProps} from 'react';

export type AnnexFigureProps = {
  /** The figure, an SVG file imported in the page (`import Fig from './figures/fig-ecdh-1.svg'`). */
  svg: ComponentType<SVGProps<SVGSVGElement>>;
  /** One-sentence text alternative, shown under the figure. */
  caption?: string;
};

/**
 * One crypto-flow figure of the annex (docs/reference/crypto-flows). The SVG is inlined so that its
 * classes pick up the colours of the current light / dark theme (src/css/custom.css, "annex").
 */
export default function AnnexFigure({svg: Svg, caption}: AnnexFigureProps): ReactNode {
  return (
    <figure className="annex-figure">
      <div className="annex-figure__scroll">
        <Svg />
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Colour legend of the annex figures. */
export function AnnexLegend(): ReactNode {
  return (
    <div className="annex-legend">
      <span className="annex-legend__item annex-legend__item--pub">request parameter / public value</span>
      <span className="annex-legend__item annex-legend__item--sec">secret, stays in the HEM</span>
      <span className="annex-legend__item annex-legend__item--out">returned to the caller</span>
    </div>
  );
}
