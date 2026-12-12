import { Route, Switch } from "wouter";
import { Navigation } from "@/components/Navigation";
import { Providers } from "./providers";
import TranslatePage from "./page";
import HistoryPage from "./history/page";
import ReadingHistoryPage from "./reading-history/page";
import SettingsPage from "./settings/page";

function NotFound() {
  return (
    <div className="bg-white rounded-lg shadow-sm p-6 text-center text-gray-500">
      페이지를 찾을 수 없습니다.
    </div>
  );
}

export function App() {
  return (
    <Providers>
      <div className="max-w-4xl mx-auto p-4 md:p-6">
        <header className="mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-primary flex items-center justify-center text-white text-xl">
              ✨
            </div>
            <div>
              <h1 className="text-2xl font-semibold text-gray-900">
                Dev Translator
              </h1>
              <p className="text-sm text-gray-500">
                한 → 영 번역
              </p>
            </div>
          </div>
        </header>
        <Navigation />
        <main>
          <Switch>
            <Route path="/" component={TranslatePage} />
            <Route path="/history" component={HistoryPage} />
            <Route path="/reading-history" component={ReadingHistoryPage} />
            <Route path="/settings" component={SettingsPage} />
            <Route component={NotFound} />
          </Switch>
        </main>
        <footer className="mt-8 text-center">
          <p className="text-xs text-gray-400">
            Powered by Gemini 1.5 Flash
          </p>
        </footer>
      </div>
    </Providers>
  );
}
