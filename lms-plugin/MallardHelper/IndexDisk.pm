package Plugins::MallardHelper::IndexDisk;

# THE INDEX'S ROWS KEPT ON DISK (bug-list item 243). Each time Lyrion starts, the plugin's index was read again from
# Lyrion's albums a page at a time (11–15 s on the owner's library), and every screen that asked meanwhile waited behind
# it — Mallard's Home asks for about 15 things at once on coming up, and they timed out ("[OFFLINE] a request missed").
# Now the rows a build read (Lyrion's own, before the owner's edits, merges and versions, which are laid on fresh from the
# store each time) are kept in Lyrion's cache folder with what Lyrion's library was then (its last scan and album count),
# as the old server's index-cache.json was. On the first ask after a restart the index is made from them at once; when
# Lyrion's library has moved since, that index answers while the new one is built behind it.
#   encode($rows, $facts, $lyrion)   the bytes to keep (taken at once: the build then changes the rows in place)
#   keep($bytes)                     written (a temporary file, then renamed: a half-written file is never read)
#   read($file, $empty)              ($rows, $facts, $lyrion) as kept (in [file], else the kept one; with no rows only when
#                                    [empty] allows), or () when nothing usable is
#   adopt($file)                     [file] (the index helper program's, item 241: the same bytes) becomes the kept one

use strict;
use JSON::XS ();
use File::Spec::Functions qw(catfile);

use constant FORMAT => 1;
my $JSON = JSON::XS->new->utf8;

sub _file {
	my $dir = eval { Slim::Utils::Prefs::preferences('server')->get('cachedir') };
	return $dir ? catfile($dir, 'mallard-index-rows.json') : undef;
}

sub encode {
	my ($rows, $facts, $lyrion) = @_;
	return eval { $JSON->encode({ format => FORMAT, lyrion => '' . $lyrion, rows => $rows, facts => $facts }) };
}

sub keep {
	my $bytes = shift;
	my $file = _file();
	return unless defined $bytes && $file;
	if (open(my $fh, '>', "$file.tmp")) { binmode $fh; print $fh $bytes; close $fh; rename "$file.tmp", $file }
}

sub read {
	my ($file, $empty) = @_;
	$file //= _file() or return;
	open(my $fh, '<', $file) or return;
	binmode $fh;
	local $/;
	my $raw = <$fh>;
	close $fh;
	my $kept = eval { $JSON->decode($raw) };
	return unless ref $kept eq 'HASH' && ($kept->{format} // 0) == FORMAT && ref $kept->{rows} eq 'ARRAY' && ($empty || @{ $kept->{rows} });
	return ($kept->{rows}, ref $kept->{facts} eq 'HASH' ? $kept->{facts} : {}, $kept->{lyrion} // '');
}

sub adopt {
	my $from = shift;
	my $file = _file();
	rename $from, $file if defined $from && $file && -f $from;
}

1;
