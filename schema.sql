-- NTProxy 5.0. A classroom belongs to one professor. There are no subjects.
CREATE TABLE students (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  roll TEXT NOT NULL UNIQUE CHECK (roll = upper(btrim(roll)) AND roll <> ''),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  admission_year INT,
  program TEXT,
  branch TEXT,
  specialization TEXT,
  tester BOOLEAN NOT NULL DEFAULT FALSE, -- tries things out, so their passkey resets are not counted
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE professors (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  projector_key TEXT UNIQUE, -- keyed hash of the projector password the professor chose
  projector_sealed TEXT, -- the same password, encrypted, so its professor can read it on their page
  seen_at TIMESTAMPTZ, -- last login, or last day of use
  active BOOLEAN NOT NULL DEFAULT TRUE,
  self_added BOOLEAN NOT NULL DEFAULT FALSE, -- registered by logging in with a college email that was not on the list, and no admin has confirmed them yet
  welcomed BOOLEAN NOT NULL DEFAULT FALSE, -- the welcome email went out, after their first login
  put_aside JSONB, -- an admin rejected them: the sessions and classes that were archived with them, to bring back if they are let in again
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE admins (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- One passkey per student: student_id is unique.
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,
  student_id BIGINT NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  public_key BYTEA NOT NULL,
  counter BIGINT NOT NULL DEFAULT 0,
  transports TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);
CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('register','login')),
  student_id BIGINT REFERENCES students(id) ON DELETE CASCADE,
  challenge TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX challenges_expiry ON challenges(expires_at);

-- Keyed by request, so wrong guesses only use up the guesser's own code.
CREATE TABLE email_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  tries INT NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX email_codes_email ON email_codes(email, sent_at);

CREATE TABLE classrooms (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  professor_id BIGINT NOT NULL REFERENCES professors(id),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  by_scan BOOLEAN NOT NULL DEFAULT FALSE, -- while it has no students, whoever scans its session joins it
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX classrooms_professor ON classrooms(professor_id);
CREATE TABLE roster (
  classroom_id BIGINT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  roll TEXT NOT NULL CHECK (roll = upper(btrim(roll))),
  name TEXT NOT NULL,
  joined_in UUID, -- the session they joined in, by scanning or by an approved request
  missed UUID[], -- the sessions held before they joined, which have them as absent
  leave_asked TIMESTAMPTZ, -- the student asked to leave, and the professor has not answered
  leave_kept TIMESTAMPTZ, -- the professor kept them
  PRIMARY KEY (classroom_id, roll)
);
CREATE INDEX roster_roll ON roster(roll);

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id BIGINT NOT NULL REFERENCES classrooms(id),
  name TEXT CHECK (char_length(name) <= 80),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  qr_closes_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  counts BOOLEAN, -- null: it counts if anyone was present. false: archived, so it counts for nobody
  joins BOOLEAN NOT NULL DEFAULT FALSE, -- its class had no students when it started, so whoever scans joins
  took_out TEXT[] -- who left the class together with it. Restoring it brings them back
);
CREATE INDEX sessions_classroom ON sessions(classroom_id, started_at DESC);
CREATE UNIQUE INDEX one_live_session ON sessions(classroom_id) WHERE ended_at IS NULL;

-- What a browser is signed in as. Only a hash of the cookie is stored.
-- kind: full, projector (classroom PC), setup (student between email code and passkey).
CREATE TABLE logins (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('student','professor','admin')),
  user_id BIGINT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'full' CHECK (kind IN ('full','projector','setup')),
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX logins_user ON logins(role, user_id);

-- One row per student per session, copied from the class list at the start,
-- so later changes to the class list never rewrite an old lecture.
CREATE TABLE attendance (
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  roll TEXT NOT NULL,
  name TEXT NOT NULL,
  present BOOLEAN NOT NULL DEFAULT FALSE,
  source TEXT CHECK (source IN ('scan','professor','admin')),
  marked_at TIMESTAMPTZ,
  PRIMARY KEY (session_id, roll)
);
CREATE INDEX attendance_roll ON attendance(roll);

-- Every change to a mark. Rows are only ever added.
CREATE TABLE attendance_log (
  id UUID PRIMARY KEY,
  seq BIGINT GENERATED ALWAYS AS IDENTITY,
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  roll TEXT NOT NULL,
  present BOOLEAN NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('scan','professor','admin')),
  actor_id BIGINT NOT NULL,
  on_projector BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT,
  undoes UUID REFERENCES attendance_log(id),
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (source <> 'admin' OR coalesce(char_length(btrim(reason)), 0) >= 3)
);
CREATE INDEX attendance_log_session ON attendance_log(session_id, roll, seq);
CREATE INDEX attendance_log_undoes ON attendance_log(undoes) WHERE undoes IS NOT NULL;

-- Every time a whole session was archived or put back. Rows are only ever added.
CREATE TABLE session_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  counts BOOLEAN NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('professor','admin')),
  actor_id BIGINT NOT NULL,
  reason TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (source <> 'admin' OR coalesce(char_length(btrim(reason)), 0) >= 3)
);
CREATE INDEX session_log_session ON session_log(session_id);

-- The only way attendance changes. It adds a history row, then works out the
-- mark from the history: the latest professor or admin decision wins, then a
-- scan. Sending the same id again changes nothing, so retries are safe.
CREATE FUNCTION mark(p_id UUID, p_session UUID, p_roll TEXT, p_present BOOLEAN, p_source TEXT,
                     p_actor BIGINT, p_projector BOOLEAN, p_reason TEXT, p_undoes UUID)
RETURNS SETOF attendance LANGUAGE plpgsql AS $$
DECLARE a attendance; l attendance_log;
BEGIN
  SELECT * INTO a FROM attendance WHERE session_id = p_session AND roll = p_roll FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF p_undoes IS NOT NULL AND NOT EXISTS (SELECT 1 FROM attendance_log WHERE id = p_undoes
      AND session_id = p_session AND roll = p_roll AND source = 'professor' AND undoes IS NULL) THEN
    RETURN NEXT a; RETURN;
  END IF;
  INSERT INTO attendance_log (id, session_id, roll, present, source, actor_id, on_projector, reason, undoes)
    VALUES (p_id, p_session, p_roll, p_present, p_source, p_actor, p_projector, p_reason, p_undoes)
    ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN RETURN NEXT a; RETURN; END IF;
  SELECT * INTO l FROM attendance_log x WHERE x.session_id = p_session AND x.roll = p_roll AND x.undoes IS NULL
    AND NOT EXISTS (SELECT 1 FROM attendance_log u WHERE u.undoes = x.id)
    ORDER BY (x.source <> 'scan') DESC, CASE WHEN x.source = 'scan' THEN -x.seq ELSE x.seq END DESC LIMIT 1;
  UPDATE attendance SET present = COALESCE(l.present, FALSE), source = l.source, marked_at = l.at
    WHERE session_id = p_session AND roll = p_roll RETURNING * INTO a;
  RETURN NEXT a;
END $$;

CREATE TABLE reset_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_by BIGINT REFERENCES admins(id),
  professor_id BIGINT REFERENCES professors(id), -- set when a professor reset it directly
  decided_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX one_pending_reset ON reset_requests(student_id) WHERE status = 'pending';

-- Students who sit in class but can't scan. scanned: they did read this session's QR, but could not sign in or are not on the list.
CREATE TABLE mark_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  why TEXT NOT NULL CHECK (why IN ('camera','scan','passkey','list')),
  scanned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  refused_at TIMESTAMPTZ,
  UNIQUE (session_id, student_id)
);

-- What admins did to people, classes and sessions. Rows are only ever added.
-- What an admin chose for the whole college. registering: who may register as a professor, 'any' email, 'college' emails or 'none'.
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE admin_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  admin_id BIGINT NOT NULL REFERENCES admins(id),
  type TEXT NOT NULL,
  what TEXT NOT NULL,
  about TEXT NOT NULL,
  detail TEXT,
  link TEXT
);

-- What went wrong for someone. role and user_id are empty when nobody was signed in.
CREATE TABLE reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  typed BOOLEAN NOT NULL, -- true: written by the person. false: noted by the page by itself
  text TEXT NOT NULL,
  page TEXT NOT NULL,
  role TEXT,
  user_id BIGINT,
  contact TEXT,
  details JSONB NOT NULL,
  done_at TIMESTAMPTZ
);
-- Photos sent with a report, made small by the browser first.
CREATE TABLE report_images (
  report_id BIGINT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  n INT NOT NULL,
  data BYTEA NOT NULL,
  PRIMARY KEY (report_id, n)
);
