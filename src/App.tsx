import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { State } from './components/ui';
import { useApp } from './context/app';
import Login from './pages/Login';
import { ContentDetail, ContentList, Dashboard, DocumentPage, Library, Versions } from './pages/public';

const Admin = lazy(() => import('./pages/admin/Admin'));

const SECTIONS = [
  ['/procedures', 'procedures', 'procedures'],
  ['/work-instructions', 'work_instructions', 'workInstructions'],
  ['/checklists', 'checklist_templates', 'checklists'],
  ['/standards', 'standards', 'standards'],
] as const;

export default function App() {
  const { isAdmin, ready } = useApp();
  return (
    <Layout>
      <Suspense fallback={<State loading />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          {SECTIONS.map(([path, collection, key]) => (
            <Route key={path} path={path}>
              <Route index element={<ContentList key={key} collection={collection} titleKey={key} base={path} />} />
              <Route path=":id" element={<ContentDetail key={key} collection={collection} base={path} />} />
            </Route>
          ))}
          <Route path="/library" element={<Library />} />
          <Route path="/library/:id" element={<DocumentPage />} />
          <Route path="/versions" element={<Versions />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin" element={!ready ? <State loading /> : isAdmin ? <Admin /> : <Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
