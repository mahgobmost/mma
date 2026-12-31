"use client";
// A block that fails to render says so, instead of taking the screen down with it.
//
// «الزرار مش بيفتح» is what a crash inside a dialog looks like from the outside: the click runs, the
// dialog throws while mounting, React unmounts the tree, and the person sees nothing at all. This
// catches that, keeps the rest of the screen, and prints the error where the dialog would have been.
import { Component, type ReactNode } from "react";
import { humanError } from "@/lib/ui/error-text";

type Props = { children: ReactNode; label: string };
type State = { error: string | null };

export class SafeRender extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: humanError(error) };
  }

  componentDidCatch(error: unknown) {
    // The developer's text belongs in the console. The person in front of the screen gets a sentence
    // she can act on — «Cannot read properties of undefined» is not one.
    console.error(`safe-render (${this.props.label}):`, error);
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" style={{ margin: "8px 0", padding: "10px 12px", borderRadius: "var(--radius-field)", border: "1px solid var(--danger-line)", background: "var(--surface-card)", color: "var(--text-primary)", fontSize: "var(--text-13)", lineHeight: 1.8 }}>
          {`«${this.props.label}» مافتحش. الخطأ متسجل في الكونسول — حدّث الصفحة، ولو اتكرر ابعتلنا وقتها.`}
        </div>
      );
    }
    return this.props.children;
  }
}
