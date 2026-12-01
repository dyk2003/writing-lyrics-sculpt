import { createRoot } from "react-dom/client";
import App from "./App";
import { Icon, iconNames } from "./Icons";
import "./style.css";
function Checks() {
  return (
    <main className="checks">
      <a href={import.meta.env.BASE_URL}>Back to studio</a>
      <section className="panel">
        <h1>Hello world</h1>
        <p>Rendered with React and TypeScript.</p>
      </section>
      <section className="panel">
        <h2>Hello styles</h2>
        <p>Studio palette, type and controls</p>
        <div className="swatches">
          {[
            "ink",
            "muted",
            "brand",
            "brand-deep",
            "mint",
            "paper",
            "surface",
            "line",
            "purple",
            "lilac",
            "warn",
            "red",
          ].map((c) => (
            <span key={c}>
              <i style={{ background: "var(--" + c + ")" }} />
              {c}
            </span>
          ))}
        </div>
        <h3>Interface heading</h3>
        <p>
          Interface body · regular, <strong>semibold</strong>
        </p>
        <p className="lyric">
          Lyric display <em>with emphasis</em>
        </p>
        <div className="icons">
          {iconNames.map((n) => (
            <span key={n}>
              <Icon name={n} />
              {n}
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  location.pathname.replace(/\/$/, "").endsWith("/checks") ? <Checks /> : <App />,
);
