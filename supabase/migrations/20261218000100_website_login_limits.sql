-- The website's login must never hold a transaction open when its server is paused part way through a request.
alter role gulf_app set idle_in_transaction_session_timeout = '20s';
alter role gulf_app set statement_timeout = '15s';
