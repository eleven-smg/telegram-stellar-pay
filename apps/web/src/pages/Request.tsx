import { RequireConfig } from '../components/ui';
import { CreateRequestForm } from './CreateRequest';

/** The #/request route: the create-payment-request form. */
export function RequestPage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <CreateRequestForm config={config} />}</RequireConfig>
  );
}