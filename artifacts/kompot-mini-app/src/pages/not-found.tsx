import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4 text-center">
      <h1 className="text-6xl font-bold text-primary mb-4 font-mono">404</h1>
      <h2 className="text-xl font-bold mb-2">Шось пішло не так</h2>
      <p className="text-muted-foreground mb-6">Такої сторінки не існує або вона була видалена.</p>
      <Link href="/" className="px-6 py-3 bg-primary text-primary-foreground rounded-full font-bold transition-transform active:scale-95">
        На головну
      </Link>
    </div>
  );
}
