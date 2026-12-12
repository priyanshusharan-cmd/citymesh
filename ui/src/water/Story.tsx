import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Captions,
  BookOpen,
  X,
  Mouse,
} from "lucide-react";
import { gsap } from "gsap";
import { Soundtrack } from "../shell/sound";
import { archive, seconds } from "../shell/data";
import { Curve } from "../shell/Lab";
import { nameOf } from "../../sim/model";
import script from "./chapters.json";
import "./story.css";
const pad = (n: number) => String(n).padStart(2, "0");
const duration = script.reduce((v, c) => v + c.duration, 0);
const clock = (s: number) =>
  pad(Math.floor(s / 60)) + ":" + pad(Math.floor(s % 60));
type Props = {
  chapter: number;
  setChapter: (n: number) => void;
  exit: () => void;
  reduce: boolean;
  paused: (v: boolean) => void;
};
export default function Story({
  chapter: i,
  setChapter,
  exit,
  reduce,
  paused,
}: Props) {
  const [auto, setAuto] = useState(false),
    [active, setActive] = useState(false),
    [voice, speak] = useState(false),
    [sound, music] = useState(true),
    [cc, captions] = useState(true),
    [transcript, read] = useState(false),
    [elapsed, tick] = useState(0);
  const soundRef = useRef<Soundtrack | null>(null),
    title = useRef<HTMLDivElement>(null);
  const elapsedRef = useRef(0);
  const audio = () => (soundRef.current ??= new Soundtrack());
  const scene = script[i],
    last = script.length - 1;
  const total =
    script.slice(0, i).reduce((v, c) => v + c.duration, 0) + elapsed;
  function go(n: number, play = auto) {
    if (n > last) {
      exit();
      return;
    }
    const next = Math.max(0, n);
    elapsedRef.current = 0;
    tick(0);
    setChapter(next);
    setAuto(play);
    setActive(true);
    read(false);
    if (play || sound || voice) audio().enable();
    if (i === next && play && auto) audio().cue(i, 0, voice, sound);
  }
  function toggle() {
    if (!active) {
      go(i, true);
      return;
    }
    if (!auto) audio().enable();
    setAuto(!auto);
  }
  useEffect(
    () => () => {
      soundRef.current?.dispose();
    },
    [],
  );
  useEffect(() => {
    paused(active && !auto);
  }, [auto, active]);
  useEffect(() => {
    if (!title.current || reduce) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".line span",
        { yPercent: 105, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.96,
          stagger: 0.09,
          ease: "power4.out",
        },
      );
      gsap.fromTo(
        ".storyDetail",
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.7, delay: 0.35, ease: "power2.out" },
      );
    }, title);
    return () => ctx.revert();
  }, [i, reduce]);
  useEffect(() => {
    if (!active) return;
    if (!auto) {
      audio().pause();
      return;
    }
    audio().cue(i, elapsedRef.current, voice, sound);
    const start = performance.now() - elapsedRef.current * 1000;
    const timer = setInterval(() => {
      elapsedRef.current = (performance.now() - start) / 1000;
      tick(elapsedRef.current);
      if (elapsedRef.current >= scene.duration) go(i + 1, true);
    }, 80);
    return () => clearInterval(timer);
  }, [i, active, auto, voice, sound]);
  useEffect(() => {
    let locked = 0,
      swipe = 0;
    const keys = (e: KeyboardEvent) => {
      if (transcript) {
        if (e.key === "Escape") read(false);
        return;
      }
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
      if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        toggle();
      }
      if (e.key === "Escape") exit();
    };
    const wheel = (e: WheelEvent) => {
      if (transcript || Math.abs(e.deltaY) < 15 || performance.now() < locked)
        return;
      locked = performance.now() + 950;
      go(i + Math.sign(e.deltaY), false);
    };
    const start = (e: TouchEvent) => {
      swipe = e.changedTouches[0].clientY;
    };
    const end = (e: TouchEvent) => {
      const dy = swipe - e.changedTouches[0].clientY;
      if (!transcript && Math.abs(dy) > 65) go(i + Math.sign(dy), false);
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("wheel", wheel);
    window.addEventListener("touchstart", start);
    window.addEventListener("touchend", end);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [i, active, auto, transcript, voice, sound]);
  const opening = !active && i === 0;
  const incident = archive.runs[i === 3 ? 1 : 3].frames[i < 5 ? 1 : 2];
  return (
    <div className={"film scene" + i + (opening ? " opening" : "")}>
      <div className="copy" key={i} ref={title}>
        <div className="chapterName">
          <span />
          {opening
            ? "A water network simulation"
            : pad(i + 1) + " / " + pad(script.length) + "    " + scene.title}
        </div>
        <h1>
          {scene.headline.split("\n").map((line) => (
            <span key={line} className="line">
              <span>{line}</span>
            </span>
          ))}
        </h1>
        <div className="storyDetail">
          {opening && (
            <>
              <p>
                Explore how a Bengaluru neighbourhood detects a water leak when
                its wireless network breaks.
              </p>
              <div className="startActions">
                <button className="watch" onClick={() => go(0, true)}>
                  <Play size={16} fill="currentColor" />
                  Play story <small>{clock(duration)}</small>
                </button>
                <button
                  className="present"
                  onClick={() => {
                    speak(false);
                    go(0, false);
                  }}
                >
                  Presenter mode <ArrowRight size={17} />
                </button>
              </div>
            </>
          )}
          {i === 1 && (
            <div className="reading">
              120 sensors <em /> 2 gateways <em /> 5 corridors
            </div>
          )}
          {i === 2 && (
            <div className="reading danger">
              {incident.down.length} relays offline <em /> Garden corridor
            </div>
          )}
          {(i === 3 || i === 4) && (
            <div className="timing">
              <div className="reading">
                {i === 3 ? "Disjoint" : "HydraMesh"} <em />
                {seconds(incident.alarm!.delay)}
              </div>
              <div>
                <b
                  style={{
                    width: (100 * incident.alarm!.delay!) / 7 + "%",
                    background: i === 3 ? "#ff8464" : "#70f2bd",
                  }}
                />
                <span />
              </div>
              <small>5 s deadline</small>
            </div>
          )}
          {i === 5 && (
            <div className="reading danger">
              {incident.active.length} hops available <em />{" "}
              {incident.buffer.length} queued
            </div>
          )}
          {i === 6 && (
            <div className="readings">
              {incident.alarm!.evidence.slice(0, 3).map((o) => (
                <div key={o.id}>
                  {nameOf(o.id)} <b>−{(3.2 - o.value).toFixed(2)} bar</b>
                </div>
              ))}
              <p>
                Inferred near {nameOf(incident.alarm!.location!)} ·{" "}
                {seconds(incident.alarm!.delay)}
              </p>
            </div>
          )}
          {i === 7 && (
            <div className="reading">
              {archive.samples.length.toLocaleString()} trials <em />
              20 seeds
            </div>
          )}
          {i === last && (
            <button className="watch" onClick={exit}>
              {__SHARE__ ? "Explore recorded run" : "Enter control room"}{" "}
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
      {i === 7 && (
        <div className="storyPlot">
          <b>On-time awareness by node loss</b>
          <Curve rows={archive.samples} />
          <small>Means at 50% loss across three failure patterns</small>
        </div>
      )}
      {active && cc && (
        <div className="subtitles" aria-live="polite">
          <span>{scene.line}</span>
        </div>
      )}
      <div className="transport">
        <div className="track">
          {script.map((s, k) => (
            <button
              title={s.title}
              aria-label={s.title}
              key={k}
              onClick={() => go(k, false)}
              className={k === i ? "current" : ""}
            >
              <span
                style={{
                  width:
                    k < i
                      ? "100%"
                      : k === i
                        ? (auto ? (100 * elapsed) / s.duration : 100) + "%"
                        : "0%",
                }}
              />
            </button>
          ))}
        </div>
        <div className="deck">
          <button title={auto ? "Pause story" : "Play story"} onClick={toggle}>
            {auto ? <Pause /> : <Play />}
          </button>
          <button
            title="Previous chapter"
            disabled={i === 0}
            onClick={() => go(i - 1)}
          >
            <ChevronLeft />
          </button>
          <button title="Next chapter" onClick={() => go(i + 1)}>
            <ChevronRight />
          </button>
          <small>
            {clock(total)} / {clock(duration)}
          </small>
          {opening && (
            <span className="scroll">
              <Mouse size={16} /> Scroll to explore
            </span>
          )}
          <div className="spacer" />
          <button
            className={voice ? "on" : ""}
            aria-pressed={voice}
            title="English voiceover"
            onClick={() => {
              audio().enable();
              speak(!voice);
            }}
          >
            {voice ? <Mic /> : <MicOff />}
            <span>Voice {voice ? "on" : "off"}</span>
          </button>
          <button
            title="Sound effects"
            aria-pressed={sound}
            onClick={() => {
              audio().enable();
              music(!sound);
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            className={cc ? "on" : ""}
            aria-pressed={cc}
            title="Captions"
            onClick={() => captions(!cc)}
          >
            <Captions />
          </button>
          <button
            title="Transcript"
            onClick={() => {
              setAuto(false);
              read(true);
            }}
          >
            <BookOpen />
            <span>Transcript</span>
          </button>
        </div>
      </div>
      {transcript && (
        <div className="transcript">
          <div className="panelTitle">
            <h2>Story transcript</h2>
            <button title="Close transcript" onClick={() => read(false)}>
              <X />
            </button>
          </div>
          {script.map((s, k) => (
            <button
              key={s.title}
              className={k === i ? "on" : ""}
              onClick={() => go(k, false)}
            >
              <b>
                {pad(k + 1)} · {s.title}
              </b>
              <p>{s.line}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
