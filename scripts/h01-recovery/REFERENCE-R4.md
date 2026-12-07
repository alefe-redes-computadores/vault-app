# H01 R4 immutable measured reference

The R4 tree remains unchanged. The official gate exercises the historical drawer
and the current candidate in real React/Chromium, then exports the current full
app and requires all original H01 assertions. The reference is no longer rebuilt
against an uncontrolled civil clock or the historical unstable parent callback.
It is an exact numeric projection of two independently measured R4 matrices
already certified by Action 47439555634. No threshold was changed.

Sources (synthetic lab data only):
- Clean R4: artifact 15896170282, ZIP SHA-256 `b2f4447f89cf27007eef4cec7b4f787b9b9f31cefdf064fe70ff31f3a00b606a`.
- Raw historical failure R4: artifact 15894028412, ZIP SHA-256 `1995055549da9e42e46399c575419fc984f94ca26c9c3940fd7d3bb7d930e991`.
- Final causal and 64-cell certificate: artifact 15897665136, ZIP SHA-256 `7c94c7738f1ce37433067bc930e7ace099726ca85932ec15aa64e4296d46f722`.

The compressed JSON is pinned by both compressed and decompressed SHA-256.
It retains exact historical failures and diagnostics, all 48 clean drawer
assertion receipts, all 32 cells per reference at 1/64 CSS px precision,
and the causal certificate. The two measured numeric matrices happen to
be identical; both are retained and checked independently.
Inspect with Python standard library: `python -c 'import zlib,sys; print(zlib.decompress(open(sys.argv[1],"rb").read()).decode())' scripts/h01-recovery/reference-r4.json.zlib`.

The comparator requires an actual current candidate PASS, all original drawer
proofs, all 32 current cells, and 64 comparisons at the original no-downgrade
thresholds. It will not promote a failed candidate or treat a historical failed
click as a passing assertion. The raw R4 runner is retained for forensic use.

Edge R5 evidence: affected gate 47446396735; cumulative strict gate 47446841087;
private real synthetic Auth/Worker/R2 and actual app queue module canary 47447027931.
No clinical payloads or credentials are included; runtime remains unchanged.
