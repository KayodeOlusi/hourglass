import { AuthEndpoints } from './auth';
import { SummaryEndpoints } from './summaries';
import { SyncEndpoints } from './sync';
import { UserEndpoints } from './users';

const Endpoints = {
  auth: AuthEndpoints,
  summaries: SummaryEndpoints,
  sync: SyncEndpoints,
  users: UserEndpoints,
};

export default Endpoints;
