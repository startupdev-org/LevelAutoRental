import { BrowserRouter as Router } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import RouterWrapper from './components/RouterWrapper';
import { ExchangeRateProvider } from './context/ExchangeRateContext';

function App() {
  return (
    <ExchangeRateProvider>
      <Router>
        <Layout>
          <RouterWrapper />
        </Layout>
      </Router>
    </ExchangeRateProvider>
  );
}

export default App;
