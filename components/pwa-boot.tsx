"use client";
// الشل اللي بيتسجل مرة واحدة على كل شاشة، والوعد اللي المتصفح بيديه للتثبيت.
//
// الـservice worker كان بيتسجل من مكوّن واحد على شاشة واحدة، فتليفون عمره ما فتح «الإشعارات» مالوش
// worker أصلًا — وتطبيق من غير worker هو رابط في المتصفح مش تطبيق. ده بيسجّله بعد أول رسم.
//
// و`beforeinstallprompt` بييجي مرة واحدة، غالبًا قبل ما الشاشة اللي فيها الزرار تتفتح، فبيتخزن هنا
// والزرار بيقراه وقت ما يظهر.
import { useEffect } from "react";

type InstallPrompt = {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** التطبيق شغّال كتطبيق متثبت ولا في تاب؟ */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const ios = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios || window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: minimal-ui)").matches;
}

/** المتصفح عرض التثبيت والزرار لسه يقدر يرد عليه؟ */
export function canInstall(): boolean {
  return deferred !== null;
}

/** آيفون ماعنده حدث تثبيت أصلًا: التثبيت من زرار المشاركة، وده حاجة شخص بيعملها بنفسه. */
export function needsShareSheet(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && !isStandalone();
}

/** اسمع لعرض المتصفح. بيرجّع الدالة اللي بتوقف السماع. */
export function watchInstallPrompt(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onPrompt = (event: Event) => {
    // من غير ده المتصفح بيعرض شريطه الصغير، والضغطة بتتصرف هناك بدل الزرار بتاعنا.
    event.preventDefault();
    deferred = event as unknown as InstallPrompt;
    emit();
  };
  const onInstalled = () => {
    deferred = null;
    emit();
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export function onInstallChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** اطلب من المتصفح يثبّت. العرض بيتصرف مرة واحدة؛ الضغطة التانية بتستنى عرض جديد. */
export async function askInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const prompt = deferred;
  if (!prompt) return "unavailable";
  deferred = null;
  await prompt.prompt();
  const choice = await prompt.userChoice;
  emit();
  return choice.outcome === "accepted" ? "accepted" : "dismissed";
}

export function PwaBoot() {
  useEffect(() => {
    const stopWatching = watchInstallPrompt();
    if (!("serviceWorker" in navigator)) return stopWatching;

    const register = () => {
      // فشل التسجيل مش محتاج بانر: التطبيق شغّال زي ما كان، والزرار مش بيظهر. السبب في الكونسول.
      navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
        console.warn("service worker registration failed", error);
      });
    };

    if (document.readyState === "complete") {
      register();
      return stopWatching;
    }
    window.addEventListener("load", register, { once: true });
    return () => {
      window.removeEventListener("load", register);
      stopWatching();
    };
  }, []);

  return null;
}
