import test from "node:test";
import assert from "node:assert/strict";
import { isLaybackTask, missingAudioTasks, missingExpenseTasks, missingMusicVideoTasks, missingTaskChanges, missingTaskId, songHasAudio, RESOLVED_EXPENSE_KEY } from "../lib/missingItems.ts";
import { musicVideoSortKey, musicVideoStep } from "../lib/musicVideoSteps.ts";

const record = { id: "r1", category: "Software", name: "Video Editor", vendor: "CapCut", amount: 11, actual_amount: null, frequency: "monthly", status: "active", payment_status: "unknown", receipt_paths: [] };
const payment = (id, purchased_on) => ({ id, finance_record_id: "r1", purchased_on, notes: "" });
const receipts = ids => ids.map(id => `r1/payments/${id}/file.pdf`);
const titles = (records, payments) => missingExpenseTasks(records, payments, "2026-12-18").map(task => task.title);

test("finds unpaid months between the first payment and last month, ignoring expected charges", () => {
  const found = titles([{ ...record, receipt_paths: receipts(["a", "b"]) }], [payment("a", "2026-08-18"), payment("b", "2026-10-18"), payment("c", "2027-01-18")]);
  assert.deepEqual(found, ["Log CapCut (Video Editor) payment for Sep 2026", "Log CapCut (Video Editor) payment for Nov 2026"]);
});

test("finds empty histories, missing prices and missing receipts", () => {
  assert.deepEqual(titles([{ ...record, amount: null }], []), ["Add a price for CapCut (Video Editor)", "Log a payment for CapCut (Video Editor)"]);
  assert.deepEqual(titles([{ ...record, frequency: "annual" }], [payment("a", "2026-11-18")]), ["Add receipt for CapCut (Video Editor) payment on Nov 18, 2026"]);
  assert.deepEqual(titles([{ ...record, amount: null, status: "cancelled" }], []), []);
  assert.deepEqual(titles([{ ...record, category: "Merch", status: "planned", frequency: "one_time" }], []), []);
});

test("matches audio like the player does", () => {
  const song = { title: "WE’RE JUST FRIENDS", slug: "were-just-friends" };
  assert.equal(songHasAudio(song, ["we're-just-friends.mp3"]), true);
  assert.equal(songHasAudio(song, ["WE'RE JUST FRIENDS v3.wav"]), true);
  assert.equal(songHasAudio(song, ["WE'RE JUST FRIENDS (ACOUSTIC).mp3", "WE'RE JUST FRIENDS (INSTRUMENTAL).mp3", "laybacks/were-just-friends.layback.mp3"]), false);
});

test("opens and closes saved tasks, keeping expenses checked off by hand", () => {
  const expenses = missingExpenseTasks([record], [], "2026-12-18");
  const audio = missingAudioTasks([{ id: "s1", title: "HOME", slug: "home", release_date: "2027-04-16" }], ["other.mp3"]);
  assert.equal(audio[0].due_at, "2027-04-09");
  const found = { expenses, audio, laybackSongIds: new Set(["s2"]) };
  const task = (id, status, song_workflow_key = null, title = "x", song_id = null) => ({ id, status, song_workflow_key, title, song_id });
  assert.deepEqual(missingTaskChanges([task(expenses[0].id, "done", "missing_expense")], found), []);
  assert.deepEqual(missingTaskChanges([task(expenses[0].id, "done", RESOLVED_EXPENSE_KEY)], found), [{ id: expenses[0].id, status: "todo", song_workflow_key: "missing_expense" }]);
  assert.deepEqual(missingTaskChanges([task("paid", "todo", "missing_expense")], found), [{ id: "paid", status: "done", song_workflow_key: RESOLVED_EXPENSE_KEY }]);
  assert.deepEqual(missingTaskChanges([task(audio[0].id, "done", "missing_audio"), task("old", "todo", "missing_audio")], found), [{ id: audio[0].id, status: "todo" }, { id: "old", status: "done" }]);
  const laybacks = [task("a", "done", null, "Make song layback HOME", "s1"), task("b", "todo", null, "Make song layback ALONE", "s2"), task("c", "blocked", null, "Make song layback HOME", "s1")];
  assert.deepEqual(missingTaskChanges(laybacks, found), [{ id: "a", status: "todo" }, { id: "b", status: "done" }]);
  assert.deepEqual(missingTaskChanges([...laybacks, task("paid", "todo", "missing_expense"), task("old", "todo", "missing_audio")], { expenses: null, audio: null, laybackSongIds: null }), []);
});

test("ids are stable UUIDs", () => {
  assert.equal(missingTaskId("a"), missingTaskId("a"));
  assert.match(missingTaskId("a"), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(isLaybackTask({ title: "Make song layback X", song_id: null }), false);
});

test("adds the music video concept and recording steps once, in order", () => {
  const song = { id: "s1", title: "A LITTLE SOUL" };
  const task = (title, status = "todo") => ({ id: title, title, status, song_id: "s1", business_area: "unreleased_song" });
  const saved = ["Edit music video shorts A LITTLE SOUL", "Edit full music video A LITTLE SOUL", "Create Music Video A LITTLE SOUL"].map(title => task(title));
  const found = missingMusicVideoTasks([song, { id: "s2", title: "NO TASKS" }], saved);
  const ordered = [...saved, ...found].map(item => item.title).sort((a, b) => musicVideoStep(a) - musicVideoStep(b));
  assert.deepEqual(ordered, ["Create Music Video A LITTLE SOUL", "Finalize music video concept A LITTLE SOUL", "Record music video A LITTLE SOUL", "Edit full music video A LITTLE SOUL", "Edit music video shorts A LITTLE SOUL"]);
  assert.deepEqual([...ordered].reverse().sort((a, b) => musicVideoSortKey(a).localeCompare(musicVideoSortKey(b))), ordered);
  assert.deepEqual(found.map(item => item.status), ["todo", "todo"]);
  assert.deepEqual(missingMusicVideoTasks([song], [...saved, ...found]), []);
  assert.deepEqual(missingMusicVideoTasks([{ ...song, youtube_music_video_url: "x" }], saved).map(item => item.status), ["done", "done"]);
  assert.equal(musicVideoStep("Record vocals A LITTLE SOUL"), -1);
});
