// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// Runs when someone sends or edits the form.
import { check } from './check-form.mjs';
import { event } from './github.mjs';

await check(event().issue);
