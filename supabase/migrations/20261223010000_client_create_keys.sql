-- A create whose response is lost is retried. The client key is the local row
-- id, so the retry returns the row the first attempt already inserted.

CREATE UNIQUE INDEX IF NOT EXISTS clients_user_client_key
  ON clients (user_id, (data->>'clientKey'))
  WHERE data->>'clientKey' IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS projects_user_client_key
  ON projects (user_id, (data->>'clientKey'))
  WHERE data->>'clientKey' IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS tasks_user_client_key
  ON tasks (user_id, (data->>'clientKey'))
  WHERE data->>'clientKey' IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS sessions_user_client_key
  ON sessions (user_id, (data->>'clientKey'))
  WHERE data->>'clientKey' IS NOT NULL;
