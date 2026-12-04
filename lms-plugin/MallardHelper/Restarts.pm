package Plugins::MallardHelper::Restarts;

# LYRION'S RESTARTS IN THE DIAGNOSTIC LOG (owner, 4 Dec, item 191: "music was playing to a Squeezelite zone and stopped
# randomly … check the logs to see if it's detectable"). A restart stops every player — Squeezelite reconnects stopped —
# and the log said so only as a bare "POST /mallard/api/lms/restart" and Lyrion's own start line, never which players it
# stopped. Now, while diagnostic logging is on:
#   asked()    the app's Restart (ApiLmsPlugins): "Lyrion restart asked from the app" and who plays now;
#   stopping() Lyrion shutting down, whoever asked (shutdownPlugin): who was playing, kept in <prefs>/plugin/mallard-run.json;
#   started()  the next start (initPlugin): why it stopped — asked from the app, or not (Lyrion's page, an update, the
#              system) — and which players had been playing and are stopped now; a run that never reached stopping() is
#              said as Lyrion ending without shutting down (a crash, killed, the machine down).
# The record is written whether or not logging is on (one small file), so a start can always say what came before.

use strict;
use utf8;
use File::Spec::Functions qw(catdir catfile);
use JSON::XS ();
use Time::HiRes ();

my $asked;   # who asked for this restart, until Lyrion stops

sub file { my $d = Slim::Utils::Prefs::dir(); defined $d && length $d ? catfile($d, 'plugin', 'mallard-run.json') : undef }

# The players playing now: [{ name, what }], what = "Artist – Title" as far as Lyrion knows it.
sub playing {
	my @out;
	for my $c (grep { $_ } Slim::Player::Client::clients()) {
		next unless eval { $c->isPlaying };
		my $name = eval { $c->name } // eval { $c->id } // '?';
		push @out, { name => '' . $name, what => _what($c) };
	}
	return \@out;
}

sub _what {
	my $c = shift;
	my $t = eval { Slim::Player::Playlist::song($c) } or return '';
	my $title = eval { $t->title } // '';
	my $artist = eval { $t->artistName } // '';
	return join(' – ', grep { defined && length } $artist, $title);
}

sub words {
	my $list = shift || [];
	return 'nothing' unless @$list;
	return join(', ', map { $_->{name} . (length($_->{what} // '') ? " ($_->{what})" : '') } @$list);
}

sub _say {
	my ($level, $text) = @_;
	return unless eval { Plugins::MallardHelper::ApiDiagnostics::on() };
	Plugins::MallardHelper::ApiDiagnostics::line($level, 'restart', $text);
}

sub _read {
	my $f = file() or return undef;
	open(my $fh, '<:raw', $f) or return undef;
	local $/;
	my $raw = <$fh>;
	close $fh;
	my $rec = eval { JSON::XS->new->utf8->decode($raw) };
	return ref $rec eq 'HASH' ? $rec : undef;
}

sub _write {
	my $rec = shift;
	my $f = file() or return;   # no prefs folder (never in Lyrion): nothing kept
	mkdir catdir(Slim::Utils::Prefs::dir(), 'plugin');
	open(my $fh, '>:raw', $f) or return;
	print $fh JSON::XS->new->utf8->canonical->encode($rec);
	close $fh;
}

# The app's Restart: said at once, with who plays now (the players the restart is about to stop).
sub asked {
	$asked = shift || 'the app';
	my $now = playing();
	_say(@$now ? 'warn' : 'info', "Lyrion restart asked from $asked; playing now, and stopped by it: " . words($now));
}

# Lyrion shutting down (its plugins' shutdown): who was playing, for the next start.
sub stopping {
	my $now = playing();
	_write({ stopped => 0 + time(), ($asked ? (asked => $asked) : ()), playing => $now });
	_say('info', 'Lyrion stopping' . ($asked ? " (a restart asked from $asked)" : '') . '; playing: ' . words($now));
}

# Lyrion started: this run marked as running at once; what came before said a few seconds later, once Lyrion is up (the
# diagnostic switch is in the store, which isn't read while the plugins start).
sub started {
	my $rec = _read();
	_write({ running => 0 + time() });
	$asked = undef;
	my @say = _startWords($rec, time());
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 5, sub { _say(@say) });
}

sub _startWords {
	my ($rec, $now) = @_;
	return ('info', 'Lyrion started') unless $rec;
	return ('warn', 'Lyrion started after ending without shutting down (a crash, killed, or the machine went down);'
		. ' whatever played then stopped') if $rec->{running};
	my $ago = $now - ($rec->{stopped} || $now);
	my $why = $rec->{asked} ? "a restart asked from $rec->{asked}" : "not asked from Mallard: Lyrion's own page, an update or the system";
	my $list = ref $rec->{playing} eq 'ARRAY' ? $rec->{playing} : [];
	return (@$list ? 'warn' : 'info', "Lyrion started again, ${ago} s after it stopped ($why); "
		. (@$list ? 'these players had been playing and are stopped now: ' . words($list) : 'nothing was playing'));
}

1;
