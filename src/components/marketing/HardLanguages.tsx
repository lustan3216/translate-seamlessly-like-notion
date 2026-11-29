import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import type { CurrentCopy } from "@/data/current-copy";
import { track } from "@/lib/analytics";
import { useMarketing } from "./MarketingShell";
import "./HardLanguages.css";

type HardLanguagesCopy = CurrentCopy["extras"]["hardLanguages"];
type Example = HardLanguagesCopy["examples"][number];

type WordSlots = Partial<Record<"desktop" | "tablet" | "mobile", [inset: string, size: number]>>;
const backgroundWords: [lang: string, text: string, slots: WordSlots][] = [
  ["ru", "Привет", { desktop: ["23px auto auto 4%", 34], tablet: ["12px auto auto 5%", 18], mobile: ["12px auto auto max(28px, 9%)", 18] }],
  ["ar", "مرحبا", { desktop: ["auto auto 32px 21%", 38], tablet: ["auto auto 12px 42%", 19], mobile: ["auto auto 12px 43%", 19] }],
  ["ko", "안녕하세요", { desktop: ["61px auto auto 23%", 22], tablet: ["12px 8% auto auto", 19], mobile: ["12px max(28px, 9%) auto auto", 17] }],
  ["fi", "Hei · Kiitos", { desktop: ["auto auto 66px 5%", 19], tablet: ["auto auto 12px 6%", 18], mobile: ["auto auto 12px max(28px, 9%)", 16] }],
  ["pl", "Cześć", { desktop: ["auto 5% 64px auto", 20], tablet: ["auto auto 12px 24%", 18], mobile: ["auto max(28px, 9%) 12px auto", 15] }],
  ["ja", "ありがとう", { desktop: ["12px auto auto 43%", 64], tablet: ["12px auto auto 40%", 19], mobile: ["12px auto auto 37%", 18] }],
  ["ka", "გამარჯობა", { desktop: ["auto auto 12px 40%", 64] }],
  ["hi", "नमस्ते", { desktop: ["68px 5% auto auto", 18], tablet: ["15px auto auto 23%", 14] }],
  ["he", "שלום", { desktop: ["17px 6% auto auto", 34], tablet: ["auto 8% 12px auto", 19] }],
  ["zh-Hant", "你好", { desktop: ["44% 2.3% auto auto", 28], mobile: ["auto 25% 12px auto", 16] }],
  ["hy", "Բարև", { desktop: ["auto 2% 31% auto", 20], mobile: ["12px auto auto 26%", 14] }],
  ["el", "Γεια σου", { desktop: ["15% auto auto 34%", 14] }],
  ["tr", "Merhaba", { desktop: ["auto 7% 16px auto", 32] }],
  ["vi", "Xin chào", { desktop: ["auto 19% 62px auto", 16] }],
  ["bn", "নমস্কার", { desktop: ["auto auto 15px 5%", 30] }],
  ["th", "สวัสดี", { tablet: ["15px 29% auto auto", 14] }],
  ["ta", "நன்றி", { tablet: ["auto 24% 12px auto", 17] }],
  ["hu", "Szia", { tablet: ["auto auto 13px 60%", 17] }],
];

function StaticLanguageWords({ activeLanguage }: { activeLanguage: string }) {
  return (
    <div className="mk-hard-words" aria-hidden="true">
      {backgroundWords.map(([lang, text, slots]) => {
        const style: Record<string, string> = {};
        for (const [width, [inset, size]] of Object.entries(slots)) {
          style[`--mk-hard-${width}-inset`] = inset;
          style[`--mk-hard-${width}-size`] = `${size}px`;
        }
        return (
          <span
            className="mk-hard-word"
            key={lang}
            lang={lang}
            dir={lang === "ar" || lang === "he" ? "rtl" : "ltr"}
            data-widths={Object.keys(slots).join(" ")}
            data-active={lang === activeLanguage || undefined}
            style={style as CSSProperties}
          >
            {text}
          </span>
        );
      })}
    </div>
  );
}

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function overlaps(a: DOMRect, b: DOMRect, gap = 0, verticalGap = gap) {
  return a.left < b.right + gap && a.right > b.left - gap
    && a.top < b.bottom + verticalGap && a.bottom > b.top - verticalGap;
}

function useFitStageWords(stageRef: RefObject<HTMLDivElement>, copy: HardLanguagesCopy) {
  useBrowserLayoutEffect(() => {
    const stage = stageRef.current;
    const backdrop = stage?.querySelector<HTMLElement>(".mk-hard-words");
    if (!stage || !backdrop) return;
    const foreground = Array.from(stage.querySelectorAll(".mk-hard-intro > *, .mk-hard-focus"));
    const words = Array.from(backdrop.children);

    const fitWords = () => {
      const bounds = stage.getBoundingClientRect();
      const foregroundRects = foreground.map((element) => element.getBoundingClientRect());
      const wordRects = words.map((word) => word.getBoundingClientRect());
      const placed: DOMRect[] = [];
      const hidden = wordRects.map((rect) => {
        const { top, right, bottom, left, width, height } = rect;
        const edge = 12;
        const corner = edge + 16;
        const nearVerticalEdge = top < bounds.top + corner || bottom > bounds.bottom - corner;
        const nearSide = left < bounds.left + corner || right > bounds.right - corner;
        if (!width || !height || (nearVerticalEdge && nearSide)
          || left < bounds.left + edge || right > bounds.right - edge
          || top < bounds.top + edge || bottom > bounds.bottom - edge) return true;

        // Reserve the 8px gap throughout the foreground's 12px entry translation.
        if (foregroundRects.some((foregroundRect) => overlaps(rect, foregroundRect, 8, 8 + 12))
          || placed.some((placedRect) => overlaps(rect, placedRect))) return true;
        placed.push(rect);
        return false;
      });

      words.forEach((word, index) => word.toggleAttribute("data-hidden", hidden[index]));
      backdrop.toggleAttribute("data-fitted", true);
    };

    fitWords();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fitWords) : undefined;
    for (const element of [stage, ...foreground, ...words]) observer?.observe(element);
    if (!observer) window.addEventListener("resize", fitWords);
    let disposed = false;
    void document.fonts?.ready.then(() => { if (!disposed) fitWords(); });
    return () => {
      disposed = true;
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", fitWords);
    };
  }, [stageRef, copy]);
}

function withDelay(ms: number): CSSProperties {
  return { "--d": `${ms}ms` } as CSSProperties;
}

function NaturalTranslation({ example }: { example: Example }) {
  const { natural, highlights, lang, dir } = example;
  const phrases = highlights.map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const highlightsPattern = phrases.length ? new RegExp(`(${phrases.join("|")})`, "g") : undefined;
  const unitPattern = new RegExp([...phrases.map((phrase) => `\\S*${phrase}\\S*`), "\\S+", "\\s+"].join("|"), "g");
  let wordIndex = 0;
  const words = (natural.match(unitPattern) ?? []).map((unit, index) => {
    if (/^\s+$/.test(unit)) return unit;
    const delay = 260 + Math.min(wordIndex++ * 35, 300);
    const parts = highlightsPattern ? unit.split(highlightsPattern) : [unit];
    return (
      <span className="mk-hard-unit" key={index} style={withDelay(delay)}>
        {parts.map((part, partIndex) => partIndex % 2 ? <mark key={partIndex}>{part}</mark> : part)}
      </span>
    );
  });
  const lastWordDelay = Math.min(Math.max(0, wordIndex - 1) * 35, 300);
  return (
    <dd className="mk-hard-natural" lang={lang} dir={dir} style={{
      "--mk-hard-mark-delay": `${440 + lastWordDelay}ms`,
    } as CSSProperties}>
      {words}
    </dd>
  );
}

function LanguageExample({ example, copy, layer, animated, onExit }: {
  example: Example;
  copy: HardLanguagesCopy;
  layer: "current" | "exit" | "hidden";
  animated: boolean;
  onExit: () => void;
}) {
  const { lang, dir, language, topic, source, literal, why } = example;
  return (
    <article
      className="mk-hard-example"
      data-layer={layer}
      data-animated={animated || undefined}
      aria-hidden={layer !== "current" || undefined}
      onAnimationEnd={(event) => {
        if (layer === "exit" && event.target === event.currentTarget) onExit();
      }}
    >
      <header className="mk-hard-example-heading mk-hard-step">
        <h3>{language}</h3>
        <p className="mk-small">{topic}</p>
      </header>
      <dl className="mk-hard-comparison">
        <div className="mk-hard-step" style={withDelay(60)}>
          <dt>{copy.sourceLabel}</dt>
          <dd>{source}</dd>
        </div>
        <div className="mk-hard-step" style={withDelay(140)}>
          <dt>{copy.literalLabel}</dt>
          <dd className="mk-hard-literal" lang={lang} dir={dir}>
            {literal}
            <span className="mk-hard-strike" aria-hidden="true">{literal}</span>
          </dd>
        </div>
        <div className="mk-hard-result">
          <dt className="mk-hard-step" style={withDelay(260)}>{copy.naturalLabel}</dt>
          <NaturalTranslation example={example} />
        </div>
        <div className="mk-hard-step" style={withDelay(820)}>
          <dt>{copy.whyLabel}</dt>
          <dd>{why}</dd>
        </div>
      </dl>
    </article>
  );
}

function useStageMotion(stageRef: RefObject<HTMLDivElement>) {
  const [enabled, setEnabled] = useState(false);
  const [entry, setEntry] = useState<"waiting" | "entering">();

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let entryObserver: IntersectionObserver | undefined;
    const syncMotion = () => {
      setEnabled(!preference.matches);
      if (preference.matches) {
        entryObserver?.disconnect();
        setEntry(undefined);
      }
    };
    syncMotion();
    preference.addEventListener("change", syncMotion);

    if (typeof IntersectionObserver !== "undefined" && !preference.matches
      && stage.getBoundingClientRect().top >= window.innerHeight) {
      setEntry("waiting");
      entryObserver = new IntersectionObserver(([record], observer) => {
        if (stage.contains(document.activeElement)) {
          setEntry(undefined);
        } else if (record.intersectionRatio >= 0.25) {
          setEntry("entering");
        } else if (record.isIntersecting && record.boundingClientRect.top < 0) {
          setEntry(undefined);
        } else {
          return;
        }
        observer.disconnect();
      }, { threshold: [0, 0.25] });
      entryObserver.observe(stage);
    }

    return () => {
      entryObserver?.disconnect();
      preference.removeEventListener("change", syncMotion);
    };
  }, [stageRef]);

  return { enabled, entry };
}

function LanguageStage({ copy, language }: { copy: HardLanguagesCopy; language: string }) {
  const { examples } = copy;
  const stageRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const motion = useStageMotion(stageRef);
  useFitStageWords(stageRef, copy);
  const [selection, setSelection] = useState({
    index: 0, previous: -1, revision: 0, animated: false, previousAnimated: false,
  });
  const { index, previous, revision, animated, previousAnimated } = selection;
  const selected = examples[index];

  useEffect(() => {
    if (!motion.enabled) {
      setSelection((current) => current.animated ? { ...current, previous: -1, animated: false } : current);
    }
  }, [motion.enabled]);

  useEffect(() => {
    const tabs = tabsRef.current;
    const indicator = indicatorRef.current;
    const button = buttonsRef.current[index];
    if (!tabs || !indicator || !button) return;

    const positionIndicator = () => {
      indicator.style.transform = `translate(${button.offsetLeft}px, ${button.offsetTop}px)`;
      indicator.style.width = `${button.offsetWidth}px`;
      indicator.style.height = `${button.offsetHeight}px`;
      tabs.dataset.indicator = "ready";
    };
    positionIndicator();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(positionIndicator);
    observer.observe(tabs);
    for (const tab of buttonsRef.current) if (tab) observer.observe(tab);
    return () => observer.disconnect();
  }, [index]);

  function selectLanguage(next: number) {
    if (next !== index) track("translation_example_select", { example_id: examples[next].id });
    setSelection((current) => current.index === next ? current : {
      index: next,
      previous: motion.enabled ? current.index : -1,
      revision: current.revision + 1,
      animated: motion.enabled,
      previousAnimated: current.animated,
    });
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, from: number) {
    let next: number;
    switch (event.key) {
      case "Home": next = 0; break;
      case "End": next = examples.length - 1; break;
      case "ArrowLeft":
      case "ArrowRight": {
        const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
        const forward = (event.key === "ArrowRight") !== rtl;
        next = (from + (forward ? 1 : -1) + examples.length) % examples.length;
        break;
      }
      default: return;
    }
    event.preventDefault();
    buttonsRef.current[next]?.focus();
    selectLanguage(next);
  }

  return (
    <section className="mk-hard mk-section mk-wrap" aria-labelledby="mk-hard-title" lang={language}>
      <div
        className="mk-hard-stage mk-photo-stage"
        ref={stageRef}
        data-entry={motion.entry}
      >
        <StaticLanguageWords activeLanguage={selected.lang} />
        <div className="mk-hard-intro">
          <p className="mk-eyebrow mk-hard-entry" style={withDelay(0)}>{copy.eyebrow}</p>
          <h2 id="mk-hard-title" className="mk-hard-entry" style={withDelay(70)}>{copy.title}</h2>
          <p className="mk-hard-entry" style={withDelay(140)}>{copy.body}</p>
          <div className="mk-hard-tabs-viewport mk-hard-entry" style={withDelay(210)}>
            <div className="mk-demo-tabs mk-hard-tabs" ref={tabsRef} role="tablist" aria-label={copy.eyebrow}>
              <span className="mk-hard-indicator" ref={indicatorRef} aria-hidden="true" />
              {examples.map(({ id, language: label }, tabIndex) => (
                <button
                  id={`mk-hard-tab-${id}`}
                  key={id}
                  ref={(button) => { buttonsRef.current[tabIndex] = button; }}
                  type="button"
                  role="tab"
                  tabIndex={index === tabIndex ? 0 : -1}
                  aria-selected={index === tabIndex}
                  aria-controls="mk-hard-example"
                  onClick={() => selectLanguage(tabIndex)}
                  onKeyDown={(event) => handleTabKey(event, tabIndex)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="mk-hard-note mk-small mk-hard-entry" style={withDelay(280)}>{copy.note}</p>
        </div>
        <div className="mk-hard-card-area">
          <div
            id="mk-hard-example"
            className="mk-hard-focus mk-hard-entry"
            style={withDelay(280)}
            role="tabpanel"
            tabIndex={0}
            aria-labelledby={`mk-hard-tab-${selected.id}`}
            aria-live="polite"
            aria-atomic="true"
          >
            {examples.map((example, exampleIndex) => {
              const current = exampleIndex === index;
              const exiting = motion.enabled && exampleIndex === previous;
              const layer = current ? "current" : exiting ? "exit" : "hidden";
              const layerRevision = current ? revision : exiting ? revision - 1 : "sizing";
              return (
                <LanguageExample
                  key={`${example.id}-${layerRevision}`}
                  example={example}
                  copy={copy}
                  layer={layer}
                  animated={motion.enabled && (current ? animated : exiting && previousAnimated)}
                  onExit={() => setSelection((state) => state.revision === revision ? { ...state, previous: -1 } : state)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export function HardLanguages() {
  const { copy, currentLanguage } = useMarketing();
  return <LanguageStage copy={copy.extras.hardLanguages} language={currentLanguage.code} />;
}
