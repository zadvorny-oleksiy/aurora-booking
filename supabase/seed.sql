-- Demo data for "Aurora Studio" — a FICTIONAL salon used for a portfolio demo.
-- The data itself lives in private.reset_demo_data() (see migrations), which also runs every night.
-- Running this restores the demo: catalogue, schedule and sample bookings. User accounts are kept.

select private.reset_demo_data();
