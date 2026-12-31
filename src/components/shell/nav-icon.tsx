export function NavIcon({ name }: { name: string }) {
  if (name === "menu" || name === "close" || name === "chevron") {
    const paths = { menu: "M4 6h16M4 12h16M4 18h16", close: "m6 6 12 12M6 18 18 6", chevron: "m9 5 7 7-7 7" };
    return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
  }
  if (name === "practice") {
    return (
      <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 2.8h4" />
        <path d="M12 5.2a7.8 7.8 0 1 1 0 15.6 7.8 7.8 0 0 1 0-15.6Z" />
        <path d="M12 9.1v4.2l2.7 1.6" />
        <path d="m17.6 6.4 1.2-1.2" />
      </svg>
    );
  }
  if (name === "cube") {
    return (
      <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.2 19.5 7.4v8.8L12 20.8l-7.5-4.6V7.4L12 3.2Z" />
        <path d="m4.9 7.7 7.1 4.1 7.1-4.1M12 11.8v8.1" />
      </svg>
    );
  }
  if (name === "stats") {
    return (
      <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5.5 19V9.8M12 19V5M18.5 19v-6.2" />
      </svg>
    );
  }
  if (name === "tutorials") {
    return (
      <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.5 5.2A2.2 2.2 0 0 1 6.7 3h4.1c.7 0 1.2.5 1.2 1.2V20c0-1.1-.9-2-2-2H4.5V5.2Z" />
        <path d="M19.5 5.2A2.2 2.2 0 0 0 17.3 3h-4.1c-.7 0-1.2.5-1.2 1.2V20c0-1.1.9-2 2-2h5.5V5.2Z" />
      </svg>
    );
  }
  if (name === "settings") {
    return (
      <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.2a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.8l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.2a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.2a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.8v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.2a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2Z" />
        <path d="M9 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z" />
      </svg>
    );
  }
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.8 19.1 8v8L12 20.2 4.9 16V8L12 3.8Z" />
      <path d="m8.2 10.1 3.8 2.2 3.8-2.2M12 12.3v4.2" />
    </svg>
  );
}
