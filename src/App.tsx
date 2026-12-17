import { AppShell } from "@/components/layout/AppShell";
import { WorkspaceProvider } from "@/core/storage";

export function App() {
  return (
    <WorkspaceProvider>
      <AppShell />
    </WorkspaceProvider>
  );
}

export default App;
