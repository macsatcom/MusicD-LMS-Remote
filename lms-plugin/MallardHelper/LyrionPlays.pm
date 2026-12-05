package Plugins::MallardHelper::LyrionPlays;

# THE PHONE'S PLAYS IN LYRION'S OWN PLAY COUNTS (owner, 3 Dec, bug-list item 149: "tell LMS what's been played for LMS
# to register play counts to its library … should a user stop using Mallard"). Away from home the phone plays on its own
# (item 142), so Lyrion never streams those tracks and never counts them. Each play the phone hands back (phone/plays,
# ApiPhoneList.pm), once — the play log's de-duplication decides — is counted as Lyrion counts its own players' plays
# (Slim::Player::Song: the track's persistent row, playcount + 1, lastplayed), never while Lyrion scans (its scanner
# holds that table: kept and counted when the scan is over). At home Lyrion's own player plays and counts; the phone
# sends no plays then, so nothing is counted twice.
#   urlLike($id)   a stream id's address pattern in Lyrion's tracks ("qobuz-123" → "qobuz://123.%"), or undef
#   count($plays)  [{ id, ts }] counted (now, or once a scan is over)

use strict;
use Plugins::MallardHelper::Nested;
use Time::HiRes ();

use constant BUSY => 300;   # Lyrion scanning: looked at again this much later
use constant MAX => 2000;   # plays held at most while Lyrion scans

my @held;
my $log;

sub init { $log = shift }

sub urlLike {
	my $id = shift;
	return undef unless defined $id && !ref $id;
	return "$1://$2.%" if "$id" =~ /^(qobuz|tidal)-([0-9]+)$/;
	return undef;
}

# Lyrion's track for a phone item's id: a library file's own (numeric), or a Qobuz/TIDAL track Lyrion imported.
sub _track {
	my $id = shift;
	return undef unless defined $id && !ref $id;
	if ("$id" =~ /^[0-9]+$/) { return eval { Slim::Schema->find('Track', 0 + $id) } }
	my $like = urlLike($id) // return undef;
	return eval { Slim::Schema->search('Track', { url => { like => $like } })->first };
}

sub count {
	my $plays = shift;
	for my $p (grep { ref $_ eq 'HASH' && defined $_->{id} } @{ ref $plays eq 'ARRAY' ? $plays : [] }) {
		push @held, { id => '' . $p->{id}, ts => (defined $p->{ts} && "$p->{ts}" =~ /^[0-9]+/ ? 0 + $p->{ts} : Time::HiRes::time() * 1000) };
	}
	splice @held, 0, @held - MAX if @held > MAX;
	_flush();
}

sub _flush {
	return if Plugins::MallardHelper::Nested::later(\&_flush);
	Slim::Utils::Timers::killTimers(undef, \&_flush);
	return unless @held;
	if (eval { Slim::Music::Import->stillScanning }) {
		Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + BUSY, \&_flush);
		return;
	}
	my $n = 0;
	for my $p (splice @held) {
		my $t = _track($p->{id}) or next;
		my $row = eval { $t->retrievePersistent } or next;
		my $at = int($p->{ts} / 1000);
		eval {
			$row->set(playcount => ($row->playcount || 0) + 1);
			$row->set(lastplayed => $at) if !$row->lastplayed || $row->lastplayed < $at;
			$row->update;
			$n++;
			1;
		} or ($log && $log->warn("mallard: a play couldn't be counted in Lyrion: $@"));
	}
	$log->info("mallard: $n of the phone's plays counted in Lyrion") if $log && $n;
}

1;
