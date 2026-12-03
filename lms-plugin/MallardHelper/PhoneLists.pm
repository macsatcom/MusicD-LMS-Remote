package Plugins::MallardHelper::PhoneLists;

# THE PHONE'S OWN LIST, AWAY FROM HOME (owner, 3 Dec, bug-list item 142): away, This phone is its own music player — it
# holds the whole queue and skips, seeks and plays on with no signal — and the plugin is its music server. Nothing but the
# phone controls it away (Lyrion doesn't list it there), so there is no command channel: the phone asks the plugin what a
# play request MEANS (a list of tracks, ApiPhoneList.pm), fetches each by its id (/phone/file), has the plugin keep the
# next ones made (PhoneFiles.pm) and hands back what it played (the play log, Plays.pm). The pure half:
#   item($track, $extra)          a library track (Album.pm trackRecord) as the phone plays it, or undef
#   serviceItems($album, $tracks) a Qobuz/TIDAL album's tracks (ById.pm `mallard album`) as the phone plays them
#   gainMode($clientPrefs)        the phone's player's levelling ({ mode, local, remote }), Lyrion's player prefs
#   addPlays($rows, $plays, $now) the play log with the phone's plays added: (new rows, how many were new, the new plays)
#   fromQueue($rows, $cur, $make) a room's queue as the phone's own list, from the playing track (item 144): (items, start)
#   toQueue($ids, $index, $urlOf) the phone's own list as Lyrion's addresses for a room (item 144): (urls, start)
#   streamUrl($id, $known, $ext)  a streaming track's Lyrion address: the one seen, else made from its id
# An item is { id, title, artist, album, duration, tracknum, disc, image_key, offset, gain }: id a library file's own
# (numeric) or "qobuz-<n>"/"tidal-<n>" (PhoneFiles.pm streamOf); gain the ReplayGain facts Lyrion would read for it
# ({ track, track_peak, album, album_peak, remote }), from which the phone works out the dB as Lyrion does
# (Slim::Player::ReplayGain fetchGainMode). `_url` (a stream's Lyrion address) is the caller's, never sent.

use strict;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::PhoneFiles;
use Plugins::MallardHelper::Plays;

use constant BACK => 90 * 24 * 60 * 60 * 1000;   # a play older than this isn't taken (a clock gone wrong)

sub _s { my $v = shift; Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '' }
sub _n { my $x = shift; return undef unless defined $x && !ref $x && length $x; my $v = Plugins::MallardHelper::JS::num($x); defined $v && $v == $v ? $v : undef }
sub _pos { my $v = _n(shift); defined $v && $v > 0 ? 0 + $v : undef }

sub item {
	my ($t, $extra) = @_;
	return undef unless ref $t eq 'HASH';
	$extra = {} unless ref $extra eq 'HASH';
	my ($id, $url) = (Plugins::MallardHelper::PhoneFiles::own({ id => $t->{id}, url => $t->{url} }));
	($id, $url) = Plugins::MallardHelper::PhoneFiles::streamOf($t->{url}) unless defined $id;
	return undef unless defined $id;
	my %o = (id => '' . $id, title => _s($t->{title}), artist => _s($t->{artist}), album => _s($t->{album}));
	my $d = _pos($t->{duration});
	$o{duration} = $d if defined $d;
	for (['tracknum', $t->{trackNum} // $t->{tracknum}], ['disc', $t->{_disc} // $t->{disc}]) { my $v = _pos($_->[1]); $o{ $_->[0] } = int($v) if defined $v }
	my $key = _s($t->{coverId}) || _s($extra->{image_key});
	$o{image_key} = $key if length $key;
	$o{offset} = 0 + $extra->{offset} if defined _n($extra->{offset});
	$o{gain} = $extra->{gain} if ref $extra->{gain} eq 'HASH' && %{ $extra->{gain} };
	$o{_url} = $url if defined $url;
	return \%o;
}

sub serviceItems {
	my ($al, $tracks, $imageKey) = @_;
	$al = {} unless ref $al eq 'HASH';
	my @out;
	for my $t (@{ ref $tracks eq 'ARRAY' ? $tracks : [] }) {
		next unless ref $t eq 'HASH';
		my ($id, $url) = Plugins::MallardHelper::PhoneFiles::streamOf($t->{url});
		next unless defined $id;
		my $o = item({ id => '', url => $t->{url}, title => $t->{title}, artist => $al->{artist}, album => $al->{title},
			duration => $t->{duration}, tracknum => $t->{tracknum}, disc => $t->{disc} }, { image_key => $imageKey, gain => { remote => 1 } });
		push @out, $o if $o;
	}
	return \@out;
}

# The levelling Lyrion's player prefs say for the phone's player ({ replayGainMode, localReplayGain, remoteReplayGain },
# raw): mode 0 off, 1 track, 2 album, 3 smart; local (a library track with no gain of its own), remote (a stream's).
sub gainMode {
	my $p = shift;
	$p = {} unless ref $p eq 'HASH';
	my $mode = _n($p->{replayGainMode});
	$mode = 0 unless defined $mode && $mode >= 0 && $mode <= 3;
	my %out = (mode => int($mode));
	my $remote = _n($p->{remoteReplayGain});
	$out{remote} = defined $remote ? 0 + $remote : -5;   # Lyrion's own default (Slim::Player::Squeezebox2)
	my $local = _n($p->{localReplayGain});
	$out{local} = 0 + $local if defined $local;
	return \%out;
}

# [rows] (the store's play log) with [plays] (the phone's: { ts ms, track, artist, album, duration }) added, each once —
# a play sent again (the phone resends what it didn't hear answered) is the same ts and track — and none from the future
# or more than 90 days back. (new rows, count added).
sub addPlays {
	my ($rows, $plays, $now) = @_;
	my $all = ref $rows eq 'ARRAY' ? $rows : [];
	my %had = map { (($_->{ts} // '') . '|' . _s($_->{track})) => 1 } grep { ref $_ eq 'HASH' } @$all;
	my ($added, @new) = (0);
	for my $p (sort { (_n($a->{ts}) // 0) <=> (_n($b->{ts}) // 0) } grep { ref $_ eq 'HASH' } @{ ref $plays eq 'ARRAY' ? $plays : [] }) {
		my $ts = _n($p->{ts});
		next unless defined $ts && $ts <= $now && $ts >= $now - BACK && length _s($p->{track});
		$ts = int($ts);
		next if $had{ $ts . '|' . _s($p->{track}) }++;
		$all = Plugins::MallardHelper::Plays::append($all, { ts => $ts, track => _s($p->{track}), artist => _s($p->{artist}), album => _s($p->{album}),
			duration => _pos($p->{duration}) // 0 }, $now);
		$added++;
		push @new, { ts => $ts, id => $p->{id} };
	}
	return ($all, $added, \@new);
}

# THE LIST GOES WITH THE PHONE (owner, 3 Dec, item 144). Going away, the home room's queue becomes the phone's own list:
# [rows] Lyrion's status rows (each with its 'playlist index'), [cur] the playing place, [make] a row as an item or undef
# (a radio, an app's stream: nothing the phone can fetch). (items, start), or () when the playing track itself can't be
# played on the phone — then nothing is handed over.
sub fromQueue {
	my ($rows, $cur, $make) = @_;
	my (@items, $start);
	for my $r (grep { ref $_ eq 'HASH' } @{ ref $rows eq 'ARRAY' ? $rows : [] }) {
		my $it = $make->($r);
		if (defined $r->{'playlist index'} && "$r->{'playlist index'}" eq "$cur") { return () unless $it; $start = 0 + @items }
		push @items, $it if $it;
	}
	return defined $start ? (\@items, $start) : ();
}

# Coming home, the phone's own list goes to the room: each id as Lyrion's address ([urlOf]: undef for one it can't name),
# and where track [index] is among those named. (urls, start), or () when the track playing can't be named.
sub toQueue {
	my ($ids, $index, $urlOf) = @_;
	my (@urls, $start);
	my $k = 0;
	for my $id (@{ ref $ids eq 'ARRAY' ? $ids : [] }) {
		my $u = $urlOf->(_s($id));
		if ($k++ == $index) { return () unless defined $u; $start = 0 + @urls }
		push @urls, $u if defined $u;
	}
	return defined $start ? (\@urls, $start) : ();
}

# A streaming track's Lyrion address: the one seen in a list ([known]), else made from its id as the service's plugin
# names its tracks ([ext]: { qobuz => 'flac'|'mp3', tidal => 'flc'|'m4a' }); undef for any other id.
sub streamUrl {
	my ($id, $known, $ext) = @_;
	return $known if defined $known && length $known;
	$ext = {} unless ref $ext eq 'HASH';
	return 'qobuz://' . $1 . '.' . ($ext->{qobuz} || 'flac') if ($id // '') =~ /^qobuz-(\d+)$/;
	return 'tidal://' . $1 . '.' . ($ext->{tidal} || 'flc') if ($id // '') =~ /^tidal-(\d+)$/;
	return undef;
}

1;
